import React, { useState } from 'react';
import { GoogleAuthProvider, signInWithPopup } from 'firebase/auth';
import { CheckCircle2, ExternalLink, LogIn, ShieldCheck, AlertCircle } from 'lucide-react';
import { APK_AUTH_SCHEME, auth, googleProvider } from '../firebase';

const ANDROID_PACKAGE = 'vn.toolhub.app';

export const ApkAuthBridgeView: React.FC = () => {
  const [status, setStatus] = useState<'idle' | 'signing_in' | 'success' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState('');
  const [userLabel, setUserLabel] = useState('');
  const [intentUrl, setIntentUrl] = useState('');
  const [schemeUrl, setSchemeUrl] = useState('');

  const isAndroid =
    typeof navigator !== 'undefined' && /android/i.test(navigator.userAgent || '');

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

      // Use query params (?) so Android Chrome's intent://...#Intent;...;end URI parses cleanly
      // and stays compact (id_token alone is sufficient for Firebase GoogleAuthProvider.credential).
      const queryParams = new URLSearchParams();
      if (idToken) {
        queryParams.set('id_token', idToken);
      } else if (accessToken) {
        queryParams.set('access_token', accessToken);
      }

      const qs = queryParams.toString();
      const nextSchemeUrl = `${APK_AUTH_SCHEME}?${qs}`;
      const nextIntentUrl = `intent://auth?${qs}#Intent;scheme=toolhub;package=${ANDROID_PACKAGE};end`;

      setUserLabel(result.user.displayName || result.user.email || 'Tài khoản Google');
      setSchemeUrl(nextSchemeUrl);
      setIntentUrl(nextIntentUrl);
      setStatus('success');

      // Attempt immediate bounce-back to the installed Android ToolHub APK
      window.location.href = isAndroid ? nextIntentUrl : nextSchemeUrl;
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

  const primaryReturnHref = isAndroid ? intentUrl : schemeUrl;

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
              Xác thực an toàn qua Chrome rồi quay lại ứng dụng Android
            </p>
          </div>
        </div>

        {status === 'success' ? (
          <div className="space-y-3.5">
            <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/25 p-4 flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
              <div className="text-sm">
                <p className="font-semibold text-emerald-300">Đăng nhập Google thành công!</p>
                <p className="text-slate-300 mt-0.5">
                  Tài khoản: <span className="font-medium text-white">{userLabel}</span>
                </p>
                <p className="text-xs text-slate-400 mt-1">
                  Bấm nút màu xanh bên dưới để quay lại ứng dụng ToolHub và hoàn tất đồng bộ.
                </p>
              </div>
            </div>

            <a
              href={primaryReturnHref}
              className="w-full py-3.5 px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-500 active:scale-[0.99] transition text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-lg shadow-emerald-600/25"
            >
              <ExternalLink className="w-4 h-4" />
              Quay lại ứng dụng ToolHub
            </a>

            {isAndroid && schemeUrl && (
              <a
                href={schemeUrl}
                className="w-full py-2.5 px-4 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 transition text-slate-300 font-medium text-xs flex items-center justify-center gap-1.5"
              >
                Mở bằng liên kết dự phòng (toolhub://)
              </a>
            )}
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
              Sau khi chọn tài khoản Google, bấm nút &ldquo;Quay lại ứng dụng ToolHub&rdquo; để đồng
              bộ toàn bộ dữ liệu Firebase vào app.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
