import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  UserPlus,
  Save,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { usePenugasan } from '@/context/PenugasanContext';
import { usePokja } from '@/hooks/usePokja';
import { buildUnitKerjaOptions } from '@/utils/penugasanHelpers';
import type { UnitKerjaType } from '@/types';

export const TambahAnggotaPage = () => {
  const navigate = useNavigate();
  const { addPegawai } = usePenugasan();
  const { pokjas } = usePokja();
  const unitOptions = useMemo(() => buildUnitKerjaOptions(pokjas), [pokjas]);
  const [formData, setFormData] = useState<{
    nama: string;
    nip: string;
    jabatan: string;
    unitKerja: UnitKerjaType;
    email: string;
  }>({
    nama: '',
    nip: '',
    jabatan: '',
    unitKerja: 'RBI',
    email: '',
  });
  const [isSaved, setIsSaved] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setErrorMsg(null);

    const nama = formData.nama.trim();
    const nip = formData.nip.trim();
    const jabatan = formData.jabatan.trim();

    if (!nama || !nip || !jabatan) {
      setErrorMsg('Nama, NIP, dan Jabatan wajib diisi.');
      return;
    }

    setIsSubmitting(true);
    const result = await addPegawai({
      nama,
      nip,
      jabatan,
      unitKerja: formData.unitKerja,
      email: formData.email.trim(),
      role: 'PEGAWAI',
    });
    setIsSubmitting(false);

    if (!result.success) {
      setErrorMsg(result.message || 'Gagal menambahkan data pegawai baru.');
      return;
    }

    setIsSaved(true);
    setTimeout(() => {
      navigate('/super-admin/anggota');
    }, 650);
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      {/* Header */}
      <div className="border-b border-slate-200 pb-4">
        <h1 className="text-2xl font-bold text-slate-800 flex items-center gap-2">
          <UserPlus className="h-6 w-6 text-purple-600" />
          Tambah Data Pegawai
        </h1>
        <p className="text-sm text-slate-500">
          Simpan data kepegawaian sekaligus aktifkan akun login dalam satu tabel PostgreSQL.
        </p>
      </div>

      {errorMsg && (
        <div className="flex items-center gap-3 rounded-2xl bg-rose-50 border border-rose-200 p-4 text-rose-800 animate-in fade-in">
          <AlertCircle className="h-5 w-5 text-rose-600 shrink-0" />
          <span className="text-sm font-semibold">{errorMsg}</span>
        </div>
      )}

      {isSaved && (
        <div className="flex items-center gap-3 rounded-2xl bg-emerald-50 border border-emerald-200 p-4 text-emerald-800 animate-in fade-in">
          <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
          <span className="text-sm font-semibold">
            Data pegawai "{formData.nama}" berhasil disimpan!
          </span>
        </div>
      )}

      {/* Form */}
      <form onSubmit={handleSubmit} className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-6">
        <div className="grid gap-6 md:grid-cols-2">
          <div className="md:col-span-2">
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
              Nama Lengkap Pegawai Beserta Gelar
            </label>
            <input
              type="text"
              required
              placeholder="Contoh: Dr. H. Bambang Setiawan, M.Ed."
              value={formData.nama}
              onChange={(e) => setFormData({ ...formData, nama: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm focus:border-purple-500 focus:outline-none focus:ring-2 focus:ring-purple-500/20"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
              Nomor Induk Pegawai (NIP)
            </label>
            <input
              type="text"
              required
              placeholder="Contoh: 198507112009021002"
              value={formData.nip}
              onChange={(e) => setFormData({ ...formData, nip: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm focus:border-purple-500 focus:outline-none focus:ring-2 focus:ring-purple-500/20"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
              Email Kedinasan
            </label>
            <input
              type="email"
              required
              placeholder="nama@pemda.go.id"
              value={formData.email}
              onChange={(e) => setFormData((prev) => ({ ...prev, email: e.target.value }))}
              className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm focus:border-purple-500 focus:outline-none focus:ring-2 focus:ring-purple-500/20"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
              Jabatan / Posisi
            </label>
            <input
              type="text"
              required
              placeholder="Contoh: Pranata Komputer Ahli Muda"
              value={formData.jabatan}
              onChange={(e) => setFormData({ ...formData, jabatan: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm focus:border-purple-500 focus:outline-none focus:ring-2 focus:ring-purple-500/20"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
              Unit Kerja / POKJA
            </label>
            <select
              value={formData.unitKerja}
              onChange={(e) => setFormData({ ...formData, unitKerja: e.target.value as UnitKerjaType })}
              className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm focus:border-purple-500 focus:outline-none focus:ring-2 focus:ring-purple-500/20 bg-white"
            >
              {unitOptions.map((unit) => (
                <option key={unit.kode} value={unit.kode}>
                  {unit.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Buttons */}
        <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
          <button
            type="button"
            onClick={() => navigate('/super-admin/anggota')}
            className="rounded-xl border border-slate-200 px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="inline-flex items-center gap-2 rounded-xl bg-purple-600 px-6 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-purple-700 disabled:opacity-60 transition cursor-pointer"
          >
            <Save className="h-4 w-4" /> {isSubmitting ? 'Menyimpan...' : 'Simpan Pegawai'}
          </button>
        </div>
      </form>
    </div>
  );
};
