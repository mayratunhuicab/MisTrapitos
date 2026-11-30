"use client";

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useUser } from '@/firebase';

// El Panel de Control se integró en Inventario. Esta ruta se conserva porque el
// inicio de sesión y algunos enlaces llegan aquí: solo redirige según el rol.
export default function DashboardPage() {
  const router = useRouter();
  const { user, isUserLoading } = useUser();

  useEffect(() => {
    if (isUserLoading || !user?.role) return;
    router.replace(user.role === 'empleado' ? '/dashboard/sales' : '/dashboard/inventory');
  }, [user, isUserLoading, router]);

  return (
    <div className="flex h-screen items-center justify-center">
      <p className="font-sans text-2xl text-white">Redirigiendo...</p>
    </div>
  );
}
