import { useMemo, useState } from 'react';
import type { AjuanSuratTugas, UnitKerjaType } from '@/types';

const UNIT_OPTIONS: UnitKerjaType[] = ['RBI', 'Fastingkom', 'Kepeg', 'PM'];

const STATUS_OPTIONS = [
  { value: 'SURAT_TERBIT', label: 'Diapprove' },
  { value: 'VERIFIKASI_SUBBAGIAN', label: 'Diproses' },
  { value: 'PERSETUJUAN_PIMPINAN', label: 'Diproses (Pimpinan)' },
  { value: 'DRAFT', label: 'Draft' },
  { value: 'DITOLAK', label: 'Dibatalkan' },
];

export const useAjuanTableFilter = (
  ajuanList: AjuanSuratTugas[],
  options?: { includeDraftStatus?: boolean },
) => {
  const includeDraftStatus = options?.includeDraftStatus ?? false;
  const statusOptions = useMemo(
    () =>
      includeDraftStatus
        ? STATUS_OPTIONS
        : STATUS_OPTIONS.filter((opt) => opt.value !== 'DRAFT'),
    [includeDraftStatus],
  );
  const [selectedUnits, setSelectedUnits] = useState<UnitKerjaType[]>([]);
  const [isUnitFilterOpen, setIsUnitFilterOpen] = useState(false);
  const [openFilter, setOpenFilter] = useState<string | null>(null);
  const [selectedStatuses, setSelectedStatuses] = useState<string[]>([]);
  const [selectedApplicants, setSelectedApplicants] = useState<string[]>([]);
  const [selectedAssignees, setSelectedAssignees] = useState<string[]>([]);
  const [selectedLocations, setSelectedLocations] = useState<string[]>([]);
  const [selectedSpecificLocations, setSelectedSpecificLocations] = useState<string[]>([]);

  const activeFilterCount =
    selectedUnits.length +
    selectedStatuses.length +
    selectedApplicants.length +
    selectedAssignees.length +
    selectedLocations.length +
    selectedSpecificLocations.length;

  const filteredAjuan = useMemo(
    () =>
      ajuanList.filter((item) => {
        const matchesUnit = selectedUnits.length === 0 || selectedUnits.includes(item.unitKerja);
        const matchesStatus =
          selectedStatuses.length === 0 || selectedStatuses.includes(item.status);
        const matchesApplicant =
          selectedApplicants.length === 0 || selectedApplicants.includes(item.pengaju.nama);
        const matchesAssignee =
          selectedAssignees.length === 0 ||
          item.pegawaiDitugaskan.some((pegawai) => selectedAssignees.includes(pegawai.nama));
        const matchesLocation =
          selectedLocations.length === 0 || selectedLocations.includes(item.lokasiPenugasan);
        const matchesSpecificLocation =
          selectedSpecificLocations.length === 0 ||
          selectedSpecificLocations.includes(item.lokasiSpesifik || '');
        return (
          matchesUnit &&
          matchesStatus &&
          matchesApplicant &&
          matchesAssignee &&
          matchesLocation &&
          matchesSpecificLocation
        );
      }),
    [
      ajuanList,
      selectedUnits,
      selectedStatuses,
      selectedApplicants,
      selectedAssignees,
      selectedLocations,
      selectedSpecificLocations,
    ],
  );

  const applicantOptions = useMemo(
    () =>
      Array.from(new Map(ajuanList.map((item) => [item.pengaju.nama, item.pengaju.nama]))).map(
        ([value, label]) => ({ value, label }),
      ),
    [ajuanList],
  );

  const assigneeOptions = useMemo(
    () =>
      Array.from(
        new Map(
          ajuanList
            .flatMap((item) => item.pegawaiDitugaskan)
            .map((pegawai) => [pegawai.nama, pegawai.nama]),
        ),
      ).map(([value, label]) => ({ value, label })),
    [ajuanList],
  );

  const locationOptions = useMemo(
    () =>
      Array.from(new Set(ajuanList.map((item) => item.lokasiPenugasan))).map((value) => ({
        value,
        label: value,
      })),
    [ajuanList],
  );

  const specificLocationOptions = useMemo(
    () =>
      Array.from(
        new Set(ajuanList.map((item) => item.lokasiSpesifik).filter(Boolean) as string[]),
      ).map((value) => ({ value, label: value })),
    [ajuanList],
  );

  const toggleUnitFilter = (unit: UnitKerjaType) => {
    setSelectedUnits((currentUnits) =>
      currentUnits.includes(unit)
        ? currentUnits.filter((currentUnit) => currentUnit !== unit)
        : [...currentUnits, unit],
    );
  };

  const toggleFilterValue = (
    setter: React.Dispatch<React.SetStateAction<string[]>>,
    value: string,
  ) => {
    setter((current) =>
      current.includes(value) ? current.filter((item) => item !== value) : [...current, value],
    );
  };

  const resetFilters = () => {
    setSelectedUnits([]);
    setSelectedStatuses([]);
    setSelectedApplicants([]);
    setSelectedAssignees([]);
    setSelectedLocations([]);
    setSelectedSpecificLocations([]);
    setIsUnitFilterOpen(false);
    setOpenFilter(null);
  };

  return {
    selectedUnits,
    setSelectedUnits,
    isUnitFilterOpen,
    setIsUnitFilterOpen,
    openFilter,
    setOpenFilter,
    selectedStatuses,
    setSelectedStatuses,
    selectedApplicants,
    setSelectedApplicants,
    selectedAssignees,
    setSelectedAssignees,
    selectedLocations,
    setSelectedLocations,
    selectedSpecificLocations,
    setSelectedSpecificLocations,
    activeFilterCount,
    filteredAjuan,
    unitOptions: UNIT_OPTIONS,
    statusOptions,
    applicantOptions,
    assigneeOptions,
    locationOptions,
    specificLocationOptions,
    toggleUnitFilter,
    toggleFilterValue,
    resetFilters,
  };
};

