import { useMemo, useState } from 'react';
import { buildUnitKerjaOptions, getAssignablePegawaiList } from '../../utils/penugasanHelpers';
import { usePokja } from '../../hooks/usePokja';
import { Plus, X, ChevronDown } from 'lucide-react';
import { usePenugasan } from '@/context/PenugasanContext';
import { useAuth } from '@/hooks/useAuth';
import { useWilayahIndonesia } from '@/hooks/useWilayahIndonesia';
import { SearchableWilayahDropdown } from '@/components/ui/SearchableWilayahDropdown';
import { toIsoDateString } from '@/utils/formatter';
import type { AjuanSuratTugas, UnitKerjaType } from '@/types';

type DraftAjuanModalProps = {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (ajuan: AjuanSuratTugas) => void;
  nextNumber: number;
};

const getLocalDate = (offsetDays = 0) => {
  const date = new Date();
  date.setDate(date.getDate() + offsetDays);
  return toIsoDateString(date);
};

export const DraftAjuanModal = ({ isOpen, onClose, onSubmit, nextNumber }: DraftAjuanModalProps) => {
  const tomorrow = getLocalDate(1);
  const { pegawaiList } = usePenugasan();
  const { pokjas } = usePokja();
  const unitOptions = useMemo(() => buildUnitKerjaOptions(pokjas), [pokjas]);
  const { user } = useAuth();
  const [regionError, setRegionError] = useState('');
  const [isPegawaiDropdownOpen, setIsPegawaiDropdownOpen] = useState(false);
  const [coordinates, setCoordinates] = useState<[number, number]>([-6.9147, 107.6098]);
  const assignablePegawaiList = useMemo(
    () => getAssignablePegawaiList(pegawaiList),
    [pegawaiList],
  );
  const [formData, setFormData] = useState(() => ({
    perihal: '',
    unitKerja: 'RBI' as UnitKerjaType,
    pegawaiIds: assignablePegawaiList[0] ? [assignablePegawaiList[0].id] : ([] as string[]),
    provinceId: '',
    cityId: '',
    lokasiSpesifik: '',
    tanggalMulai: getLocalDate(),
    tanggalSelesai: tomorrow,
    deskripsi: '',
  }));

  const { provinces, cities, isWilayahLoading, previewProvinsi, previewKota } =
    useWilayahIndonesia(formData.provinceId, formData.cityId, (lat, lng) =>
      setCoordinates([lat, lng]),
    );

  const togglePegawai = (id: string) => {
    setFormData((prev) => {
      const exists = prev.pegawaiIds.includes(id);
      return {
        ...prev,
        pegawaiIds: exists ? prev.pegawaiIds.filter((item) => item !== id) : [...prev.pegawaiIds, id],
      };
    });
  };

  if (!isOpen) return null;

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const assignedPegawai = assignablePegawaiList.filter((pegawai) =>
      formData.pegawaiIds.includes(pegawai.id),
    );
    if (assignedPegawai.length === 0) {
      return;
    }
    if (!previewProvinsi || !previewKota) {
      setRegionError('Pilih provinsi dan kota/kabupaten domisili terlebih dahulu.');
      return;
    }

    const pengaju =
      (user && pegawaiList.find((p) => p.id === user.id || p.nip === user.nip)) ||
      assignedPegawai[0] ||
      pegawaiList[0];

    setIsPegawaiDropdownOpen(false);
    onSubmit({
      id: `draft-${Date.now()}`,
      nomorSurat: `DRAFT-ST/${formData.unitKerja}/${new Date().getFullYear()}/${nextNumber}`,
      perihal: formData.perihal,
      pengaju,
      pegawaiDitugaskan: assignedPegawai,
      unitKerja: formData.unitKerja,
      tanggalMulai: formData.tanggalMulai,
      tanggalSelesai: formData.tanggalSelesai,
      lokasiPenugasan: `${previewKota}, ${previewProvinsi}`,
      lokasiSpesifik: formData.lokasiSpesifik,
      koordinat: coordinates,
      deskripsi: formData.deskripsi,
      status: 'DRAFT',
      workflow: [],
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="draft-ajuan-title">
      <form onSubmit={handleSubmit} className="max-h-[90vh] w-full max-w-3xl space-y-5 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between border-b border-slate-100 pb-4">
          <div>
            <h2 id="draft-ajuan-title" className="text-xl font-bold text-slate-900">Buat Draft Ajuan ST</h2>
            <p className="mt-1 text-sm text-slate-500">Lengkapi data penugasan sebelum menyimpan draft.</p>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700" aria-label="Tutup formulir">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="space-y-2 text-sm text-slate-700"><span>Perihal Ajuan</span><input required value={formData.perihal} onChange={(event) => setFormData({ ...formData, perihal: event.target.value })} className="w-full rounded-xl border border-slate-200 px-4 py-3 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-200" /></label>
          <label className="space-y-2 text-sm text-slate-700"><span>Unit Kerja</span><select value={formData.unitKerja} onChange={(event) => setFormData({ ...formData, unitKerja: event.target.value as UnitKerjaType })} className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-200">{unitOptions.map((unit) => <option key={unit.kode} value={unit.kode}>{unit.label}</option>)}</select></label>
          <div className="relative space-y-2 text-sm text-slate-700">
            <span className="block">Pegawai Ditugaskan</span>
            <button
              type="button"
              onClick={() => setIsPegawaiDropdownOpen((prev) => !prev)}
              aria-expanded={isPegawaiDropdownOpen}
              className="flex w-full items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-left text-slate-700 outline-none transition-colors hover:border-blue-400 focus:border-blue-400 focus:ring-2 focus:ring-blue-200 cursor-pointer"
            >
              <span className="truncate">
                {formData.pegawaiIds.length === 0
                  ? 'Pilih Pegawai'
                  : formData.pegawaiIds.length === 1
                    ? pegawaiList.find((p) => p.id === formData.pegawaiIds[0])?.nama || '1 Pegawai Dipilih'
                    : `${formData.pegawaiIds.length} Pegawai Dipilih`}
              </span>
              <ChevronDown className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${isPegawaiDropdownOpen ? 'rotate-180' : ''}`} />
            </button>

            {isPegawaiDropdownOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setIsPegawaiDropdownOpen(false)} />
                <div className="absolute left-0 right-0 z-50 mt-1.5 max-h-60 overflow-y-auto rounded-xl border border-slate-200 bg-white p-2 shadow-xl">
                  <div className="flex items-center justify-between border-b border-slate-100 px-2 pb-2 text-xs">
                    <span className="font-bold text-slate-700">Pilih Pegawai ({formData.pegawaiIds.length})</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setFormData((prev) => ({ ...prev, pegawaiIds: assignablePegawaiList.map((p) => p.id) }))}
                        className="text-[11px] font-semibold text-blue-600 hover:underline cursor-pointer"
                      >
                        Pilih Semua
                      </button>
                      {formData.pegawaiIds.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setFormData((prev) => ({ ...prev, pegawaiIds: [] }))}
                          className="text-[11px] font-semibold text-rose-600 hover:underline cursor-pointer"
                        >
                          Reset
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="space-y-1 pt-2">
                    {assignablePegawaiList.map((pegawai) => {
                      const isSelected = formData.pegawaiIds.includes(pegawai.id);
                      return (
                        <label
                          key={pegawai.id}
                          className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-2 text-xs transition-colors ${
                            isSelected ? 'bg-blue-50/70 text-blue-900 font-semibold' : 'text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => togglePegawai(pegawai.id)}
                              className="h-4 w-4 shrink-0 rounded border-slate-300 accent-blue-600 focus:ring-blue-500"
                            />
                            <span className="truncate">{pegawai.nama}</span>
                          </div>
                          <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                            {pegawai.unitKerja}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              </>
            )}
          </div>
          <label className="space-y-2 text-sm text-slate-700"><span>Lokasi/Tempat Penugasan</span><input required placeholder="Contoh: Kantor Kecamatan Bandung Tengah" value={formData.lokasiSpesifik} onChange={(event) => setFormData({ ...formData, lokasiSpesifik: event.target.value })} className="w-full rounded-xl border border-slate-200 px-4 py-3 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-200" /></label>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2 text-sm text-slate-700">
            <span className="block">Provinsi Domisili</span>
            <SearchableWilayahDropdown
              options={provinces}
              value={formData.provinceId}
              onChange={(nextProvinceId) => {
                setRegionError('');
                setFormData({ ...formData, provinceId: nextProvinceId, cityId: '' });
              }}
              placeholder={provinces.length === 0 ? 'Memuat provinsi...' : 'Pilih provinsi'}
              searchPlaceholder="Ketik nama provinsi..."
              emptyMessage="Provinsi tidak ditemukan."
              disabled={provinces.length === 0}
              size="comfortable"
            />
          </div>
          <div className="space-y-2 text-sm text-slate-700">
            <span className="block">Kota/Kabupaten Domisili</span>
            <SearchableWilayahDropdown
              options={cities}
              value={formData.cityId}
              onChange={(nextCityId) => {
                setRegionError('');
                setFormData({ ...formData, cityId: nextCityId });
              }}
              placeholder={!formData.provinceId ? 'Pilih provinsi dahulu' : 'Pilih kota/kabupaten'}
              searchPlaceholder="Ketik kota atau kabupaten..."
              emptyMessage="Kota/Kabupaten tidak ditemukan."
              disabled={!formData.provinceId}
              isLoading={isWilayahLoading}
              size="comfortable"
            />
          </div>
        </div>
        {regionError && <p className="text-sm text-rose-600">{regionError}</p>}

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="space-y-2 text-sm text-slate-700"><span>Tanggal Mulai</span><input required type="date" value={formData.tanggalMulai} onChange={(event) => { const nextStart = event.target.value; setFormData((prev) => ({ ...prev, tanggalMulai: nextStart, tanggalSelesai: nextStart && prev.tanggalSelesai && nextStart > prev.tanggalSelesai ? nextStart : prev.tanggalSelesai })); }} className="w-full rounded-xl border border-slate-200 px-4 py-3 outline-none focus:border-blue-400" /></label>
          <label className="space-y-2 text-sm text-slate-700"><span>Tanggal Selesai</span><input required type="date" min={formData.tanggalMulai} value={formData.tanggalSelesai} onChange={(event) => setFormData({ ...formData, tanggalSelesai: event.target.value })} className="w-full rounded-xl border border-slate-200 px-4 py-3 outline-none focus:border-blue-400" /></label>
        </div>

        <label className="block space-y-2 text-sm text-slate-700"><span>Deskripsi</span><textarea rows={4} value={formData.deskripsi} onChange={(event) => setFormData({ ...formData, deskripsi: event.target.value })} className="w-full rounded-xl border border-slate-200 px-4 py-3 outline-none focus:border-blue-400" /></label>
        <div className="flex justify-end gap-3 border-t border-slate-100 pt-4"><button type="button" onClick={onClose} className="rounded-xl px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-100">Batal</button><button type="submit" className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"><Plus className="h-4 w-4" />Simpan Draft</button></div>
      </form>
    </div>
  );
};
