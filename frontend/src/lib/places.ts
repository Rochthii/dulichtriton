import { supabase } from './supabase';
import { Place } from '@/components/PlaceCard';
import { sanitizeFilterTerm } from './postgrestFilterSanitizer';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const masterPois = require('@/data/triton_pois_full.json') as any[];
// eslint-disable-next-line @typescript-eslint/no-require-imports
const canonicalPlacesArtifact = require('@/data/places.canonical.json') as { places?: any[] };

function findMasterMatchForCanonical(cp: any, list: any[]): any | undefined {
  const cid = String(cp?.canonical_id || '').trim().toLowerCase();
  if (!cid) return undefined;
  const altNames = Array.isArray(cp?.alt_names)
    ? cp.alt_names.map((n: unknown) => String(n).toLowerCase()).filter(Boolean)
    : [];

  return list.find((p) => {
    const pid = String(p.id || '').toLowerCase();
    const pslug = String(p.slug || '').toLowerCase();
    const pname = String(p.name || '').toLowerCase();
    return (
      pid === cid ||
      pslug === cid ||
      pid.startsWith(`${cid}-`) ||
      pslug.startsWith(`${cid}-`) ||
      (cp.name && pname === String(cp.name).toLowerCase()) ||
      altNames.some((alt: string) => pname.includes(alt))
    );
  });
}

function mergeCanonicalPlace(cp: any, matchedMaster?: any): Place {
  const canonicalPhotos = Array.isArray(cp.photos)
    ? cp.photos.map((url: unknown) => (typeof url === 'string' ? { url } : url))
    : undefined;
  const firstPhoto = Array.isArray(cp.photos) && typeof cp.photos[0] === 'string' ? cp.photos[0] : undefined;

  return {
    ...(matchedMaster || {}),
    id: matchedMaster?.id || cp.canonical_id,
    place_id: matchedMaster?.place_id || matchedMaster?.id || cp.canonical_id,
    slug: matchedMaster?.slug || cp.canonical_id,
    canonical_id: cp.canonical_id,
    name: cp.name || matchedMaster?.name,
    commune: cp.commune || matchedMaster?.commune || 'Tri Tôn',
    address: cp.address || matchedMaster?.address || `${cp.commune || 'Tri Tôn'}, An Giang`,
    category: cp.category || matchedMaster?.category || 'culture',
    tourism_category: cp.tourism_category || matchedMaster?.tourism_category,
    description: cp.description || matchedMaster?.description,
    latitude: cp.coordinates?.latitude ?? matchedMaster?.latitude ?? 10.4128,
    longitude: cp.coordinates?.longitude ?? matchedMaster?.longitude ?? 105.0068,
    photos: canonicalPhotos?.length ? canonicalPhotos : matchedMaster?.photos,
    image_url: firstPhoto || matchedMaster?.image_url,
    verification_status: cp.verification_status,
    is_verified: cp.is_verified,
    review_id: cp.review_id,
    verified_at: cp.verified_at,
    expires_at: cp.expires_at,
    source_url: cp.source_url,
    is_active: cp.is_active ?? true,
  } as Place;
}

let placesMapCache: Map<string, Place> | null = null;
let lastCacheTime = 0;

/**
 * Supabase is optional at build time: without real env vars the client in
 * ./supabase falls back to placeholder.supabase.co, whose queries never
 * resolve in time and kill Next.js SSG (build worker 60s limit, e.g. /map).
 * Skip the network call entirely in that case, and race every live query
 * against a 10s timeout, falling back to the verified local master POIs
 * (the same fallback these functions already used on error/empty).
 */
const SUPABASE_CONFIGURED = Boolean(
  process.env.NEXT_PUBLIC_SUPABASE_URL &&
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY &&
  !process.env.NEXT_PUBLIC_SUPABASE_URL.includes('placeholder')
);

function withTimeout<T>(promise: PromiseLike<T>, ms = 10000): Promise<T> {
  return Promise.race([
    Promise.resolve(promise),
    new Promise<T>((_, reject) =>
      setTimeout(() => reject(new Error('Supabase query timed out')), ms)
    ),
  ]);
}

function filterMasterPois(commune?: string, category?: string): Place[] {
  let list = masterPois as Place[];
  if (commune && commune !== 'Tất cả') {
    list = list.filter(p => p.commune === commune);
  }
  if (category && category !== 'Tất cả') {
    list = list.filter(p => p.category === category || p.tourism_category === category);
  }
  return list;
}

/**
 * Bulk fetch and cache all active places in memory.
 * Eliminates 500+ individual Supabase network roundtrips during Next.js SSG build,
 * speeding up build time from ~115s down to < 20s!
 */
async function getCachedPlacesMap(): Promise<Map<string, Place>> {
  const now = Date.now();
  if (placesMapCache && (now - lastCacheTime < 60000)) {
    return placesMapCache;
  }

  const map = new Map<string, Place>();

  // 1. Initialize with local master POIs
  if (Array.isArray(masterPois)) {
    for (const p of masterPois) {
      if (p.slug) map.set(p.slug, p as Place);
      if (p.id) map.set(p.id, p as Place);
      if (p.name) map.set(p.name.toLowerCase(), p as Place);
    }
  }

  // 2. Fetch live updates in ONE single bulk query (skipped without real env)
  if (!SUPABASE_CONFIGURED) {
    placesMapCache = map;
    lastCacheTime = now;
    return map;
  }
  try {
    const { data, error } = await withTimeout(supabase
      .from('places')
      .select('*')
      .eq('is_active', true));

    if (!error && data && data.length > 0) {
      for (const p of data) {
        const local = (p.slug ? map.get(p.slug) : null) || (p.id ? map.get(p.id) : null);
        const merged: Place = {
          ...local,
          ...p,
          detailed_story: p.detailed_story || local?.detailed_story,
          field_tips: p.field_tips || local?.field_tips,
        } as Place;

        if (p.slug) map.set(p.slug, merged);
        if (p.id) map.set(p.id, merged);
      }
    }
  } catch (err) {
    console.warn('[getCachedPlacesMap] Using master POIs fallback:', err);
  }

  // 3. Register canonical manifest aliases after DB merge so canonical metadata stays authoritative
  const canonicalList = Array.isArray(canonicalPlacesArtifact?.places) ? canonicalPlacesArtifact.places : [];
  for (const cp of canonicalList) {
    if (!cp?.canonical_id) continue;
    const matched =
      map.get(cp.canonical_id) ||
      findMasterMatchForCanonical(cp, Array.from(new Set(map.values())));
    const merged = mergeCanonicalPlace(cp, matched);
    map.set(cp.canonical_id, merged);
    if (cp.name) map.set(String(cp.name).toLowerCase(), merged);
  }

  placesMapCache = map;
  lastCacheTime = now;
  return map;
}

/**
 * Fetch featured places dynamically from live Supabase database
 */
export async function getFeaturedPlaces(limit: number = 6): Promise<Place[]> {
  if (!SUPABASE_CONFIGURED) {
    return (masterPois as Place[]).slice(0, limit);
  }
  try {
    const { data, error } = await withTimeout(supabase
      .from('places')
      .select('*')
      .eq('is_active', true)
      .order('rating', { ascending: false })
      .limit(limit));

    if (error || !data || data.length === 0) {
      return (masterPois as Place[]).slice(0, limit);
    }

    return data as Place[];
  } catch (err) {
    console.error('Failed to query Supabase places:', err);
    return (masterPois as Place[]).slice(0, limit);
  }
}

/**
 * Fetch all places filtered by commune dynamically from Supabase
 */
export async function getPlacesByCommune(commune?: string): Promise<Place[]> {
  return getPlacesFiltered(commune);
}

/**
 * Fetch all places filtered by commune and category dynamically from Supabase
 */
export async function getPlacesFiltered(commune?: string, category?: string): Promise<Place[]> {
  if (!SUPABASE_CONFIGURED) {
    return filterMasterPois(commune, category);
  }
  try {
    let query = supabase
      .from('places')
      .select('*')
      .eq('is_active', true)
      .order('rating', { ascending: false });

    if (commune && commune !== 'Tất cả') {
      query = query.eq('commune', commune);
    }

    if (category && category !== 'Tất cả') {
      const cleanCategory = sanitizeFilterTerm(category);
      if (cleanCategory) {
        query = query.or(`category.eq.${cleanCategory},tourism_category.eq.${cleanCategory}`);
      }
    }

    const { data, error } = await withTimeout(query);

    if (error || !data || data.length === 0) {
      return filterMasterPois(commune, category);
    }

    return data as Place[];
  } catch (err) {
    console.error('Failed to query Supabase places:', err);
    return filterMasterPois(commune, category);
  }
}

/**
 * Fetch place detail by ID or slug with instant in-memory lookup.
 */
export async function getPlaceById(idOrSlug: string): Promise<Place | null> {
  let decoded = idOrSlug;
  try {
    decoded = decodeURIComponent(idOrSlug).trim();
  } catch {
    decoded = idOrSlug.trim();
  }

  const map = await getCachedPlacesMap();

  // 1. Instant RAM lookup (0.001ms)
  let found = map.get(decoded) || map.get(idOrSlug) || map.get(decoded.toLowerCase());
  if (found) return found;

  // 2. Exact match in master array
  found = (masterPois as any[]).find(
    (p: any) =>
      p.slug === decoded ||
      p.slug === idOrSlug ||
      p.id === decoded ||
      p.id === idOrSlug ||
      p.name?.toLowerCase() === decoded.toLowerCase()
  );

  return (found as Place) || null;
}
