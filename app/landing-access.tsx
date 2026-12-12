'use client';
import { useEffect, useState } from 'react';
export default function LandingAccess() {
  const [active, setActive] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/v1/me', { cache: 'no-store', signal: controller.signal })
      .then(response => { if (response.ok) setActive(true); }).catch(() => {});
    return () => controller.abort();
  }, []);
  return <div className="landing-actions">
    <a className="landing-button" href={active ? '/compte' : '/compte?mode=sign-up'}>{active ? 'Accéder à mon espace' : 'Commencer mon livre'} <span aria-hidden="true">↗</span></a>
    {!active && <a className="landing-login" href="/compte">Se connecter</a>}
  </div>;
}
