import React, { useCallback, useEffect, useState } from 'react';
import { RotateCw } from 'lucide-react';
import { apiService } from '@/api/apiService';

interface CaptchaProps {
  onCaptchaChange: (captchaId: string) => void;
}

export const Captcha: React.FC<CaptchaProps> = ({ onCaptchaChange }) => {
  const [image, setImage] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const refreshCaptcha = useCallback(() => {
    setReloadKey((value) => value + 1);
  }, []);

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    setErrorMsg(null);
    onCaptchaChange('');

    void (async () => {
      const res = await apiService.getCaptcha();
      if (!active) return;
      if (res.success && res.data?.id && res.data.image) {
        setImage(res.data.image);
        onCaptchaChange(res.data.id);
      } else {
        setImage('');
        setErrorMsg(res.message || 'Gagal memuat CAPTCHA.');
        onCaptchaChange('');
      }
      setIsLoading(false);
    })();

    return () => {
      active = false;
    };
  }, [onCaptchaChange, reloadKey]);

  return (
    <div className="flex items-center gap-2">
      <div className="relative flex h-12 w-[180px] items-center justify-center overflow-hidden rounded-lg border border-slate-300 bg-slate-100 shadow-xs">
        {isLoading ? (
          <span className="text-[11px] font-medium text-slate-500">Memuat...</span>
        ) : errorMsg ? (
          <span className="px-2 text-center text-[10px] font-medium leading-tight text-rose-600">
            {errorMsg}
          </span>
        ) : (
          <img
            src={image}
            alt="CAPTCHA keamanan"
            className="block h-12 w-[180px] cursor-pointer select-none"
            onClick={refreshCaptcha}
            title="Klik untuk memperbarui CAPTCHA"
          />
        )}
      </div>
      <button
        type="button"
        onClick={refreshCaptcha}
        disabled={isLoading}
        className="p-2 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg border border-slate-200 transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
        title="Refresh CAPTCHA"
      >
        <RotateCw className="w-4 h-4" />
      </button>
    </div>
  );
};
