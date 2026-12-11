
'use client';
import { useState, useEffect } from 'react';
import {
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
} from '@/components/ui/sidebar';
import { 
  BookOpen,
  Home, 
  Mail, 
  ShieldCheck, 
  MessageSquare,
  CircleHelp,
  Settings,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/contexts/auth-context';

export function SidebarNav() {
  const pathname = usePathname();
  const { token, user, isLoading } = useAuth();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const menuItems = [
    { href: '/', label: 'Inicio', icon: Home, requireAuth: false },
    { href: '/history', label: 'Historial', icon: MessageSquare, requireAuth: true },
    { href: '/analyzer', label: 'Analizador', icon: ShieldCheck, requireAuth: true },
    { href: '/document', label: 'Documento Final', icon: BookOpen, requireAuth: true },
    { href: '/help', label: 'Ayuda', icon: CircleHelp, requireAuth: false },
    { href: '/contact', label: 'Contacto', icon: Mail, requireAuth: false },
  ];

  const adminItems = !isLoading && mounted && user?.is_superadmin === true
    ? [{ href: '/admin', label: 'Admin', icon: Settings, requireAuth: true }]
    : [];

  // Solo ocultar items autenticados si no estamos montados y no hay user cacheado
  const visibleItems = !mounted
    ? menuItems.filter(item => !item.requireAuth)
    : menuItems.filter(item => !item.requireAuth || token);

  return (
    <SidebarMenu suppressHydrationWarning>
      {visibleItems.map((item) => (
        <SidebarMenuItem key={item.label}>
          <SidebarMenuButton
            asChild
            isActive={mounted ? pathname === item.href : false}
            tooltip={item.label}
          >
            <Link href={item.href}>
              <item.icon />
              <span>{item.label}</span>
            </Link>
          </SidebarMenuButton>
        </SidebarMenuItem>
      ))}
      {adminItems.length > 0 && (
        <>
          <div className="my-2 border-t border-sidebar-border" />
          {adminItems.map((item) => (
            <SidebarMenuItem key={item.label}>
              <SidebarMenuButton
                asChild
                isActive={mounted ? pathname.startsWith(item.href) : false}
                tooltip={item.label}
                className="text-orange-600 dark:text-orange-400 hover:text-orange-700 dark:hover:text-orange-300"
              >
                <Link href={item.href}>
                  <item.icon />
                  <span>{item.label}</span>
                </Link>
              </SidebarMenuButton>
            </SidebarMenuItem>
          ))}
        </>
      )}
    </SidebarMenu>
  );
}
