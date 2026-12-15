import React, { useState } from 'react';
import { GoogleAuthProvider, signInWithPopup } from 'firebase/auth';
import { CheckCircle2, ExternalLink, LogIn, ShieldCheck, AlertCircle } from 'lucide-react';
import { APK_AUTH_SCHEME, auth, googleProvider } from '../firebase';

export const ApkAuthBridgeView: React.FC = () => {
  const [status, setStatus] = useState<'idle' | 'signing_in' | 'success' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState('');
  const [userLabel, setUserLabel] = useState('');
  const [deepLinkUrl, setDeepLinkUrl] = useState('');

  const handleGoogleSignIn = async () => {
    setStatus('signing_in');
    setErrorMessage('');

    try {
      const result = await signInWithPopup(auth, googleProvider);
      const cred = GoogleAuthProvider.credentialFromResult(result);

      const idToken = cred?.idToken || '';
      const accessToken = cred?.accessToken || '';

      if (!idToken && !accessToken) {
        throw new Error('Không lấy được mã xác thực từ Google. Vui lòng thử lại.');
      }

      const hashParams = new URLSearchParams();
      if (idToken) hashParams.set('id_token', idToken);
      if (accessToken) hashParams.set('access_token', accessToken);

      const targetUrl = `${APK_AUTH_SCHEME}#${hashParams.toString()}`;
      setUserLabel(result.user.displayName || result.user.email || 'Tài khoản Google');
      setDeepLinkUrl(targetUrl);
      setStatus('success');

      // Immediately bounce back into the installed Android ToolHub APK
      window.location.href = targetUrl;
    } catch (err: unknown) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code || '')
          : '';
      if (code === 'auth/popup-blocked') {
        setErrorMessage(
          'Trình duyệt đang chặn cửa sổ đăng nhập. Hãy bấm dấu 3 chấm góc trên → "Mở bằng Chrome", rồi thử lại.'
        );
      } else if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setErrorMessage('Bạn đã đóng cửa sổ đăng nhập. Bấm nút bên dưới để thử lại.');
      } else {
        setErrorMessage(
          err instanceof Error && err.message
            ? err.message
            : 'Đăng nhập Google chưa thành công. Vui lòng thử lại.'
        );
      }
      setStatus('error');
    }
  };

  return (
    <div className="min-h-screen bg-[#0F1117] text-slate-100 flex items-center justify-center p-5">
      <div className="w-full max-w-md rounded-3xl border border-white/10 bg-[#171B26] p-6 shadow-2xl">
        <div className="flex items-center gap-3 mb-5">
          <div className="w-12 h-12 rounded-2xl bg-blue-600/20 border border-blue-500/30 flex items-center justify-center text-blue-400">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-white leading-tight">
              Đăng nhập Google cho ToolHub
            </h1>
            <p className="text-xs text-slate-400 mt-0.5">
              Xác thực an toàn qua Chrome rồi tự động quay lại ứng dụng Android
            </p>
          </div>
        </div>

        {status === 'success' ? (
          <div className="space-y-4">
            <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/25 p-4 flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
              <div className="text-sm">
                <p className="font-semibold text-emerald-300">Đăng nhập thành công!</p>
                <p className="text-slate-300 mt-0.5">
                  Tài khoản: <span className="font-medium text-white">{userLabel}</span>
                </p>
                <p className="text-xs text-slate-400 mt-1">
                  Nếu ứng dụng ToolHub chưa tự mở lại, hãy bấm nút bên dưới.
                </p>
              </div>
            </div>

            <a
              href={deepLinkUrl}
              className="w-full py-3.5 px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-500 active:scale-[0.99] transition text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-lg shadow-emerald-600/25"
            >
              <ExternalLink className="w-4 h-4" />
              Quay lại ứng dụng ToolHub
            </a>
          </div>
        ) : (
          <div className="space-y-4">
            {status === 'error' && errorMessage && (
              <div className="rounded-2xl bg-rose-500/10 border border-rose-500/25 p-3.5 flex items-start gap-2.5 text-xs text-rose-200">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <span>{errorMessage}</span>
              </div>
            )}

            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={status === 'signing_in'}
              className="w-full py-3.5 px-4 rounded-2xl bg-blue-600 hover:bg-blue-500 disabled:opacity-60 active:scale-[0.99] transition text-white font-semibold text-sm flex items-center justify-center gap-2.5 shadow-lg shadow-blue-600/25"
            >
              <LogIn className="w-4 h-4" />
              {status === 'signing_in'
                ? 'Đang mở cửa sổ đăng nhập Google...'
                : 'Tiếp tục đăng nhập bằng Google'}
            </button>

            <p className="text-[11px] text-slate-400 text-center leading-relaxed">
              Sau khi chọn tài khoản Google, trình duyệt sẽ tự động đưa bạn quay trở lại ứng dụng
              ToolHub và đồng bộ toàn bộ dữ liệu Firebase.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
