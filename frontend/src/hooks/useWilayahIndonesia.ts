import { useEffect, useRef, useState } from 'react';

export interface Wilayah {
  id: string;
  name: string;
}

/**
 * Shared hook to load Indonesian provinces/cities and resolve city coordinates via Nominatim.
 */
export const useWilayahIndonesia = (
  provinsiId: string,
  kotaId: string,
  onCoordinatesResolved: (lat: number, lng: number) => void,
) => {
  const [provinces, setProvinces] = useState<Wilayah[]>([]);
  const [cities, setCities] = useState<Wilayah[]>([]);
  const [isWilayahLoading, setIsWilayahLoading] = useState(false);
  const callbackRef = useRef(onCoordinatesResolved);

  useEffect(() => {
    callbackRef.current = onCoordinatesResolved;
  }, [onCoordinatesResolved]);

  useEffect(() => {
    const controller = new AbortController();
    fetch('https://www.emsifa.com/api-wilayah-indonesia/api/provinces.json', {
      signal: controller.signal,
    })
      .then((response) => (response.ok ? response.json() : Promise.reject()))
      .then((data: Wilayah[]) => setProvinces(data))
      .catch(() => {
        if (!controller.signal.aborted) setProvinces([]);
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!provinsiId) {
      const clearTimer = window.setTimeout(() => {
        setCities([]);
        setIsWilayahLoading(false);
      }, 0);
      return () => window.clearTimeout(clearTimer);
    }
    const controller = new AbortController();
    let isSettled = false;
    const loadTimer = window.setTimeout(() => {
      if (!controller.signal.aborted && !isSettled) {
        setIsWilayahLoading(true);
      }
    }, 0);
    fetch(
      `https://www.emsifa.com/api-wilayah-indonesia/api/regencies/${encodeURIComponent(provinsiId)}.json`,
      { signal: controller.signal },
    )
      .then((response) => (response.ok ? response.json() : Promise.reject()))
      .then((data: Wilayah[]) => setCities(data))
      .catch(() => {
        if (!controller.signal.aborted) setCities([]);
      })
      .finally(() => {
        isSettled = true;
        window.clearTimeout(loadTimer);
        if (!controller.signal.aborted) setIsWilayahLoading(false);
      });
    return () => {
      isSettled = true;
      window.clearTimeout(loadTimer);
      controller.abort();
    };
  }, [provinsiId]);

  useEffect(() => {
    if (kotaId && cities.length > 0) {
      const kotaName = cities.find((c) => c.id === kotaId)?.name;
      if (kotaName) {
        const controller = new AbortController();
        fetch(
          `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(`${kotaName}, Indonesia`)}`,
          { signal: controller.signal },
        )
          .then((res) => (res.ok ? res.json() : Promise.reject()))
          .then((data: Array<{ lat: string; lon: string }>) => {
            if (!controller.signal.aborted && Array.isArray(data) && data.length > 0) {
              const lat = parseFloat(data[0].lat);
              const lng = parseFloat(data[0].lon);
              if (Number.isFinite(lat) && Number.isFinite(lng)) {
                callbackRef.current(lat, lng);
              }
            }
          })
          .catch((err) => {
            if (!controller.signal.aborted) console.error('Geocoding failed', err);
          });
        return () => controller.abort();
      }
    }
  }, [kotaId, cities]);

  const previewProvinsi = provinces.find((item) => item.id === provinsiId)?.name || '';
  const previewKota = cities.find((item) => item.id === kotaId)?.name || '';

  return {
    provinces,
    cities,
    isWilayahLoading,
    previewProvinsi,
    previewKota,
  };
};

