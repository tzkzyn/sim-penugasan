import { useState, useMemo } from 'react';
import { usePenugasan } from '@/context/PenugasanContext';
import type { LokasiPenugasanPegawai, Pegawai } from '@/types';

export type FilterMode = 'ALL' | 'UNIT' | 'INDIVIDU';

export const usePemetaanFilter = () => {
  const { tasks } = usePenugasan();
  const [filterMode, setFilterMode] = useState<FilterMode>('ALL');
  const [selectedUnit, setSelectedUnit] = useState<string>('');
  const [selectedPegawaiId, setSelectedPegawaiId] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');

  // Build map locations from approved ajuan surat tugas (SURAT_TERBIT only)
  const approvedTasks = useMemo(
    () => tasks.filter((item) => item.status === 'SURAT_TERBIT'),
    [tasks],
  );

  const mapLocations: LokasiPenugasanPegawai[] = useMemo(() => {
    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const resolveMapStatus = (mulai?: string, selesai?: string): 'MENDATANG' | 'AKTIF' | 'SELESAI' => {
      const start = (mulai || '').slice(0, 10);
      const end = (selesai || start).slice(0, 10);
      if (start && today < start) return 'MENDATANG';
      if (end && today > end) return 'SELESAI';
      return 'AKTIF';
    };

    return approvedTasks.map((item) => ({
      id: `approved-${item.id}`,
      suratTugasId: item.id,
      nomorSurat: item.nomorSurat,
      perihal: item.perihal,
      pegawai: item.pegawaiDitugaskan?.[0] || item.pengaju,
      unitKerja: item.unitKerja,
      lokasi: item.lokasiPenugasan,
      namaLokasi: item.lokasiSpesifik || item.lokasiPenugasan,
      alamatLengkap: [item.lokasiSpesifik, item.lokasiPenugasan].filter(Boolean).join(', '),
      koordinat: item.koordinat || [-6.2088, 106.8456],
      tanggalMulai: item.tanggalMulai,
      tanggalSelesai: item.tanggalSelesai,
      status: resolveMapStatus(item.tanggalMulai, item.tanggalSelesai),
      markerType: 'approvedAjuan' as const,
    }));
  }, [approvedTasks]);

  // Get unique pegawai from all ajuan surat tugas
  const allPegawaiInPenugasan = useMemo(() => {
    const pegawaiMap = new Map<string, Pegawai>();
    tasks.forEach((item) => {
      item.pegawaiDitugaskan?.forEach((peg) => {
        if (peg && peg.id) pegawaiMap.set(peg.id, peg);
      });
      if (item.pengaju && item.pengaju.id) {
        pegawaiMap.set(item.pengaju.id, item.pengaju);
      }
    });
    return Array.from(pegawaiMap.values());
  }, [tasks]);

  const filteredLocations = useMemo(() => {
    let filtered = mapLocations;

    if (filterMode === 'UNIT' && selectedUnit) {
      filtered = filtered.filter((loc) => loc.unitKerja === selectedUnit);
    } else if (filterMode === 'INDIVIDU' && selectedPegawaiId) {
      const matchingAjuanIds = tasks
        .filter((item) =>
          item.pegawaiDitugaskan?.some((peg) => peg.id === selectedPegawaiId) ||
          item.pengaju?.id === selectedPegawaiId
        )
        .map((item) => item.id);
      filtered = filtered.filter((loc) => matchingAjuanIds.includes(loc.suratTugasId));
    }

    if (searchQuery) {
      filtered = filtered.filter((loc) =>
        (loc.pegawai?.nama || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (loc.lokasi || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (loc.nomorSurat || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (loc.perihal || '').toLowerCase().includes(searchQuery.toLowerCase())
      );
    }

    return filtered;
  }, [mapLocations, tasks, filterMode, selectedUnit, selectedPegawaiId, searchQuery]);

  const selectedPegawai = allPegawaiInPenugasan.find((p) => p.id === selectedPegawaiId);

  const handleModeChange = (mode: FilterMode) => {
    setFilterMode(mode);
    if (mode === 'ALL') {
      setSelectedUnit('');
      setSelectedPegawaiId('');
    }
  };

  return {
    filterMode, setFilterMode, handleModeChange,
    selectedUnit, setSelectedUnit,
    selectedPegawaiId, setSelectedPegawaiId,
    searchQuery, setSearchQuery,
    filteredLocations,
    allPegawaiInPenugasan,
    mapLocations,
    selectedPegawai,
  };
};
