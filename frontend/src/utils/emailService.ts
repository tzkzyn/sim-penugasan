import emailjs from '@emailjs/browser';
import { formatDate, toIsoDateString } from '@/utils/formatter';

const SERVICE_ID = import.meta.env.VITE_EMAILJS_SERVICE_ID || 'service_placeholder';
const TEMPLATE_ID = import.meta.env.VITE_EMAILJS_TEMPLATE_ID || 'template_placeholder';
const RESET_TEMPLATE_ID = import.meta.env.VITE_EMAILJS_RESET_TEMPLATE_ID || TEMPLATE_ID;
const PUBLIC_KEY = import.meta.env.VITE_EMAILJS_PUBLIC_KEY || 'public_key_placeholder';

const isEmailJsConfigured = (): boolean =>
  SERVICE_ID !== 'service_placeholder' &&
  TEMPLATE_ID !== 'template_placeholder' &&
  PUBLIC_KEY !== 'public_key_placeholder';

export interface EmailTemplateParams {
  to_email: string;
  to_name: string;
  nomor_surat: string;
  perihal: string;
  tanggal_mulai: string;
  tanggal_selesai: string;
  lokasi: string;
  pesan_tambahan?: string;
}

export const sendEmailNotification = async (params: EmailTemplateParams) => {
  if (!isEmailJsConfigured()) {
    return { status: 200, text: 'EmailJS belum dikonfigurasi, email tidak dikirim' };
  }

  try {
    const response = await emailjs.send(
      SERVICE_ID,
      TEMPLATE_ID,
      params as unknown as Record<string, unknown>,
      PUBLIC_KEY
    );
    return response;
  } catch (error) {
    console.error('Failed to send email.', error);
    throw error;
  }
};

export interface PasswordResetEmailResult {
  sent: boolean;
  reason?: string;
}

export const sendPasswordResetEmail = async (params: {
  to_email: string;
  to_name: string;
  reset_code: string;
}): Promise<PasswordResetEmailResult> => {
  if (!isEmailJsConfigured()) {
    return {
      sent: false,
      reason:
        'Konfigurasi EmailJS belum diatur. Isi VITE_EMAILJS_SERVICE_ID, VITE_EMAILJS_TEMPLATE_ID, dan VITE_EMAILJS_PUBLIC_KEY pada file frontend/.env untuk mengirim email sungguhan.',
    };
  }

  try {
    await emailjs.send(
      SERVICE_ID,
      RESET_TEMPLATE_ID,
      {
        to_email: params.to_email,
        to_name: params.to_name,
        nomor_surat: 'RESET-PASSWORD',
        perihal: `Kode Verifikasi Reset Password: ${params.reset_code}`,
        tanggal_mulai: formatDate(toIsoDateString()),
        tanggal_selesai: '-',
        lokasi: 'SIM-Penugasan BBPPMPV BMTI',
        reset_code: params.reset_code,
        pesan_tambahan: `Gunakan kode verifikasi ${params.reset_code} untuk mengatur ulang password akun Anda. Jangan bagikan kode ini kepada siapa pun.`,
      },
      PUBLIC_KEY
    );
    return { sent: true };
  } catch (error) {
    console.error('Failed to send password reset email.', error);
    return {
      sent: false,
      reason: 'Gagal mengirim email melalui layanan EmailJS. Periksa koneksi atau konfigurasi template EmailJS Anda.',
    };
  }
};
