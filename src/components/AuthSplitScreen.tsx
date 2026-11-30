import React, { useEffect } from 'react';
import { Locale } from '../shared/i18n';
import { PublicBranding, User } from '../shared/types';

interface Props {
  locale: Locale;
  onLocaleChange: (locale: Locale) => void;
  onAuthSuccess: (token: string, user: User) => void;
  branding?: PublicBranding;
}

export const AuthSplitScreen: React.FC<Props> = ({ onAuthSuccess }) => {
  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      if (e.origin !== window.location.origin) return;
      if (e.data?.type === 'SIRUS_AUTH_SUCCESS' && e.data?.token && e.data?.user) {
        onAuthSuccess(e.data.token, e.data.user);
      }
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, [onAuthSuccess]);

  return (
    <div className="fixed inset-0 w-full h-dvh bg-[#070512]">
      <iframe
        src="/redesign-3d/index.html"
        title="Auto Post WordPress AI 3D"
        className="w-full h-full border-0 block"
      />
    </div>
  );
};
