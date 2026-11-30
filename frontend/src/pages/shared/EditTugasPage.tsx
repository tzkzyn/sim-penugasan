import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { usePenugasan } from '@/context/PenugasanContext';
import { AdminEditTugasForm } from '@/components/admin/AdminEditTugasForm';
import { getAdminBasePath } from '@/utils/formatter';
import { FileEdit } from 'lucide-react';

export const EditTugasPage = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const basePrefix = getAdminBasePath(user?.role);
  const [searchParams] = useSearchParams();
  const queryId = searchParams.get('id');
  const { tasks, pegawaiList, updateTask, deleteTask } = usePenugasan();

  const [manualTaskId, setManualTaskId] = useState<string>('');
  const selectedTaskId =
    manualTaskId && tasks.some((t) => t.id === manualTaskId)
      ? manualTaskId
      : queryId && tasks.some((t) => t.id === queryId)
        ? queryId
        : tasks[0]?.id || '';

  const currentTask = tasks.find((t) => t.id === selectedTaskId);

  if (!currentTask) {
    return (
      <div className="mx-auto max-w-4xl p-12 text-center bg-white rounded-3xl shadow-[0_6px_24px_-8px_rgba(41,34,109,0.08)]">
        <FileEdit className="mx-auto h-12 w-12 text-slate-300 mb-3" />
        <h2 className="text-lg font-bold text-slate-800">Tidak Ada Data Penugasan</h2>
        <p className="text-sm text-slate-400 mt-1 mb-4">Belum ada surat tugas yang dapat diedit di sistem.</p>
        <button
          type="button"
          onClick={() => navigate(`${basePrefix}/tugas/buat`)}
          className="rounded-2xl bg-[#29226D] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#1f1957] transition cursor-pointer"
        >
          Buat Tugas Baru
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1400px] space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-bold text-slate-900 tracking-tight">
            Edit Surat Tugas &amp; Upload Perbaikan
          </h1>
          <p className="text-xs text-slate-400">
            Perbarui nomor surat, personil, jadwal (tanggal &amp; jam), atau unggah file perbaikan Word/PDF.
          </p>
        </div>
      </div>

      <div className="bg-white p-4 sm:p-5 rounded-3xl shadow-[0_6px_24px_-8px_rgba(41,34,109,0.08)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <label className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Pilih Tugas yang Diedit:</label>
        <select
          value={selectedTaskId}
          onChange={(e) => setManualTaskId(e.target.value)}
          className="bg-[#F5F7FB] rounded-2xl px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-700 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#29226D]/25 max-w-md cursor-pointer"
        >
          {tasks.map((t) => (
            <option key={t.id} value={t.id}>
              {t.nomorSurat} - {t.perihal.substring(0, 45)}...
            </option>
          ))}
        </select>
      </div>

      <AdminEditTugasForm
        key={currentTask.id}
        currentTask={currentTask}
        allTasks={tasks}
        pegawaiList={pegawaiList}
        onSaveTask={updateTask}
        onDeleteTask={deleteTask}
      />
    </div>
  );
};

