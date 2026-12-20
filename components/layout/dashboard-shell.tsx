"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  AppstoreOutlined,
  BarChartOutlined,
  CalendarOutlined,
  ClockCircleOutlined,
  MenuOutlined,
  HomeOutlined,
  FileTextOutlined,
  KeyOutlined,
  QrcodeOutlined,
  SafetyOutlined,
  SettingOutlined,
  TeamOutlined,
  ToolOutlined,
} from "@ant-design/icons";
import { Drawer } from "antd";
import type { UserRole } from "@prisma/client";
import { NotificationBell } from "@/components/notifications/notification-bell";
import { SignOutButton } from "@/components/layout/sign-out-button";
import { AccessibilityControls } from "@/components/layout/accessibility-controls";

type DashboardShellProps = {
  children: React.ReactNode;
  userName: string;
  roleLabel: string;
  userRole: UserRole;
  active: string;
};

const baseNavigation = [
  { href: "/dashboard", label: "หน้าหลัก", icon: <HomeOutlined />, key: "dashboard" },
  { href: "/rooms", label: "ห้องทั้งหมด", icon: <AppstoreOutlined />, key: "rooms" },
  { href: "/room-timetable", label: "ตารางประจำห้อง", icon: <CalendarOutlined />, key: "room-timetable" },
  { href: "/scan", label: "สแกน QR", icon: <QrcodeOutlined />, key: "scan" },
  { href: "/borrowings", label: "ยืม-คืนห้อง", icon: <FileTextOutlined />, key: "borrowings" },
  { href: "/history", label: "ประวัติการยืม", icon: <ClockCircleOutlined />, key: "history" },
  { href: "/issues", label: "แจ้งซ่อม / ปัญหาห้อง", icon: <ToolOutlined />, key: "issues" },
];

const statisticsNavigationItem = {
  href: "/statistics",
  label: "สถิติ",
  icon: <BarChartOutlined />,
  key: "statistics",
};

const adminRoomsNavigationItem = {
  href: "/admin/rooms",
  label: "จัดการห้องและกุญแจ",
  icon: <KeyOutlined />,
  key: "admin-rooms",
};

const usersNavigationItem = {
  href: "/admin/users",
  label: "จัดการผู้ใช้",
  icon: <TeamOutlined />,
  key: "users",
};

const auditLogNavigationItem = {
  href: "/admin/audit-log",
  label: "ประวัติเข้าสู่ระบบ",
  icon: <SafetyOutlined />,
  key: "audit-log",
};

const settingsNavigationItem = {
  href: "/admin/settings",
  label: "ตั้งค่าระบบ",
  icon: <SettingOutlined />,
  key: "settings",
};

const changePasswordNavigationItem = {
  href: "/account/change-password",
  label: "เปลี่ยนรหัสผ่าน",
  icon: <KeyOutlined />,
  key: "change-password",
};

export function DashboardShell({ children, userName, roleLabel, userRole, active }: DashboardShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const navigation = userRole === "ADMIN"
    ? [
        baseNavigation[0],
        statisticsNavigationItem,
        ...baseNavigation.slice(1),
        adminRoomsNavigationItem,
        usersNavigationItem,
        auditLogNavigationItem,
        settingsNavigationItem,
        changePasswordNavigationItem,
      ]
    : userRole === "TEACHER"
      ? [
          baseNavigation[0],
          statisticsNavigationItem,
          ...baseNavigation.slice(1),
          changePasswordNavigationItem,
        ]
      : [...baseNavigation, changePasswordNavigationItem];

  useEffect(() => {
    function handlePageShow(event: PageTransitionEvent) {
      if (!event.persisted) return;

      document.documentElement.dataset.authCheck = "pending";
      void fetch("/api/auth/session", { cache: "no-store" })
        .then(async (response) => {
          if (!response.ok) throw new Error("Could not verify the restored session");
          const session = await response.json();
          if (!session?.user?.id) {
            window.location.replace("/login");
            return;
          }
          delete document.documentElement.dataset.authCheck;
        })
        .catch(() => window.location.replace("/login?logout=verify-error"));
    }

    window.addEventListener("pageshow", handlePageShow);
    return () => window.removeEventListener("pageshow", handlePageShow);
  }, []);

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <Link className="sidebar-brand" href="/dashboard">
          <span className="sidebar-logo">
            <Image
              src="/images/it-kms-logo-icon.png"
              alt="IT-KMS"
              width={40}
              height={40}
              priority
              className="sidebar-logo-img"
            />
          </span>
          <span><strong>IT-KMS</strong><small>KEY MANAGEMENT</small></span>
        </Link>
        <div className="sidebar-caption">เมนูหลัก</div>
        <nav className="sidebar-nav" aria-label="เมนูหลัก">
          {navigation.map((item) => (
            <Link className={`nav-link ${active === item.key ? "active" : ""}`} href={item.href} key={item.key}>
              {item.icon}<span>{item.label}</span>
            </Link>
          ))}
        </nav>
        <div className="sidebar-help">
          <div className="help-mark">?</div>
          <strong>ต้องการความช่วยเหลือ?</strong>
          <span>ติดต่อผู้ดูแลระบบของคุณ</span>
          <a href="mailto:admin@itkms.local">ติดต่อเรา <span>→</span></a>
        </div>
      </aside>
      <div className="main-column">
        <header className="topbar">
          <div className="breadcrumb">ระบบจัดการกุญแจ <span>/</span> หน้าหลัก</div>
          <div className="topbar-actions">
            <AccessibilityControls variant="topbar" />
            <NotificationBell />
            <div className="topbar-divider" />
            <div className="user-menu">
              <div className="avatar">{userName.charAt(0)}</div>
              <div className="user-meta"><strong>{userName}</strong><span>{roleLabel}</span></div>
              <SignOutButton />
            </div>
            <button
              className="mobile-menu-toggle"
              type="button"
              aria-label="เปิดเมนู"
              aria-expanded={mobileMenuOpen}
              onClick={() => setMobileMenuOpen(true)}
            >
              <MenuOutlined />
            </button>
          </div>
        </header>
        <main>{children}</main>
        <Drawer
          title={
            <span className="mobile-drawer-title">
              <Image
                src="/images/it-kms-logo-icon.png"
                alt=""
                width={26}
                height={26}
                className="mobile-drawer-logo"
              />
              <span>เมนู IT-KMS</span>
            </span>
          }
          placement="left"
          size="min(88vw, 360px)"
          open={mobileMenuOpen}
          onClose={() => setMobileMenuOpen(false)}
          className="mobile-menu-drawer"
        >
          <div className="mobile-drawer-user">
            <div className="avatar">{userName.charAt(0)}</div>
            <div className="user-meta">
              <strong>{userName}</strong>
              <span>{roleLabel}</span>
            </div>
          </div>
          <nav className="mobile-drawer-nav" aria-label="เมนูหลัก">
            {navigation.map((item) => (
              <Link
                className={`mobile-drawer-link ${active === item.key ? "active" : ""}`}
                href={item.href}
                key={item.key}
                onClick={() => setMobileMenuOpen(false)}
              >
                {item.icon}<span>{item.label}</span>
              </Link>
            ))}
          </nav>
          <AccessibilityControls variant="drawer" />
          <SignOutButton />
        </Drawer>
      </div>
    </div>
  );
}
