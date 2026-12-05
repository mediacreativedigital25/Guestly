import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Home, ChevronRight, ArrowLeft } from 'lucide-react';
import { useSubPageNavEntries } from '../lib/subPageNav';

export interface BreadcrumbSegment {
  label: string;
  shortCode: string;
  to?: string;
  onClick?: () => void;
  isAction?: boolean;
}

export default function RouteBreadcrumbs() {
  const location = useLocation();
  const navigate = useNavigate();
  const subPageEntries = useSubPageNavEntries();

  const rawPath = location.pathname.replace(/^\/auth\/login\/?/, '');
  const parts = rawPath ? rawPath.split('/').filter(Boolean) : [];
  const searchParams = new URLSearchParams(location.search);
  const queryTab = searchParams.get('tab');
  const queryMode = searchParams.get('mode');

  const segments: BreadcrumbSegment[] = [
    {
      label: 'Dashboard',
      shortCode: 'Dashboard',
      to: '/auth/login',
    },
  ];

  if (parts.length > 0) {
    const first = parts[0];
    const second = parts[1];
    const third = parts[2];
    const fourth = parts[3];

    if (first === 'clients') {
      segments.push({
        label: 'Clients',
        shortCode: 'Client',
        to: '/auth/login/clients',
      });
      if (second === 'add') {
        segments.push({
          label: 'Add',
          shortCode: 'Add',
          isAction: true,
        });
      } else if (second && third === 'edit') {
        segments.push({
          label: 'Edit',
          shortCode: 'Edit',
          isAction: true,
        });
      } else if (second && third === 'view') {
        segments.push({
          label: 'Detail',
          shortCode: 'View',
          isAction: true,
        });
      } else if (second && third === 'send-access') {
        segments.push({
          label: 'Kirim Akses Client',
          shortCode: 'Kirim',
          isAction: true,
        });
      }
    } else if (first === 'events') {
      segments.push({
        label: 'Events',
        shortCode: 'Events',
        to: '/auth/login/events',
      });
      if (second === 'add') {
        segments.push({
          label: 'Add',
          shortCode: 'Add',
          isAction: true,
        });
      } else if (second) {
        if (third === 'edit') {
          if ((location.state as { returnTo?: string } | null)?.returnTo) {
            segments.push({
              label: 'Detail Acara',
              shortCode: 'Detail',
              to: `/auth/login/events/${second}`,
            });
          }
          segments.push({
            label: 'Edit Acara',
            shortCode: 'Edit',
            isAction: true,
          });
        } else if (third === 'info') {
          segments.push({
            label: 'Detail Acara',
            shortCode: 'Detail',
            to: `/auth/login/events/${second}`,
          });
          segments.push({
            label: 'Info Acara',
            shortCode: 'Info',
            isAction: true,
          });
        } else if (third === 'tables') {
          segments.push({
            label: 'Detail Acara',
            shortCode: 'Detail',
            to: `/auth/login/events/${second}`,
          });
          segments.push({
            label: 'Manajemen Meja',
            shortCode: 'Tables',
            isAction: true,
          });
        } else if (third === 'rsvp-theme') {
          segments.push({
            label: 'Detail Acara',
            shortCode: 'Detail',
            to: `/auth/login/events/${second}`,
          });
          segments.push({
            label: 'Tema RSVP',
            shortCode: 'Theme',
            isAction: true,
          });
        } else if (third === 'send-access') {
          segments.push({
            label: 'Detail Acara',
            shortCode: 'Detail',
            to: `/auth/login/events/${second}`,
          });
          segments.push({
            label: 'Kirim Akses Client',
            shortCode: 'Kirim',
            isAction: true,
          });
        } else if (third === 'send-invitations') {
          segments.push({
            label: 'Detail Acara',
            shortCode: 'Detail',
            to: `/auth/login/events/${second}`,
          });
          segments.push({
            label: 'Kirim Undangan WhatsApp',
            shortCode: 'KirimUndangan',
            isAction: true,
          });
        } else if (third === 'scan') {
          segments.push({
            label: 'Detail Acara',
            shortCode: 'Detail',
            to: `/auth/login/events/${second}`,
          });
          segments.push({
            label:
              queryMode === 'souvenir'
                ? 'Scanner Souvenir'
                : queryMode === 'checkin'
                ? 'Scanner Kehadiran'
                : 'Scanner QR',
            shortCode: 'Scanner',
            isAction: true,
          });
        } else if (third === 'guests' && fourth === 'add') {
          segments.push({
            label: 'Detail Acara',
            shortCode: 'Detail',
            to: `/auth/login/events/${second}`,
          });
          segments.push({
            label: 'Add Guest',
            shortCode: 'Add Guest',
            isAction: true,
          });
        } else if (third === 'guests' && fourth) {
          segments.push({
            label: 'Detail Acara',
            shortCode: 'Detail',
            to: `/auth/login/events/${second}`,
          });
          segments.push({
            label: 'Edit Guest',
            shortCode: 'Edit Guest',
            isAction: true,
          });
        } else {
          segments.push({
            label: 'Detail Acara',
            shortCode: 'Detail',
            to: queryTab ? `/auth/login/events/${second}` : undefined,
          });
          if (queryTab === 'souvenir') {
            segments.push({
              label: 'Manajemen Souvenir',
              shortCode: 'Souvenir',
              isAction: true,
            });
          } else if (queryTab === 'guestbook') {
            segments.push({
              label: 'Buku Tamu Digital',
              shortCode: 'Guestbook',
              isAction: true,
            });
          }
        }
      }
    } else if (first === 'users') {
      segments.push({
        label: 'Manajemen User',
        shortCode: 'Users',
        to: '/auth/login/users',
      });
      if (second === 'add') {
        segments.push({
          label: 'Add',
          shortCode: 'Add',
          isAction: true,
        });
      } else if (second && third === 'edit') {
        segments.push({
          label: 'Edit',
          shortCode: 'Edit',
          isAction: true,
        });
      }
    } else if (first === 'businesses') {
      segments.push({
        label: 'Manajemen Bisnis & Partner',
        shortCode: 'Businesses',
        to: '/auth/login/businesses',
      });
      if (second === 'add') {
        segments.push({
          label: 'Add',
          shortCode: 'Add',
          isAction: true,
        });
      } else if (second && third === 'edit') {
        segments.push({
          label: 'Edit',
          shortCode: 'Edit',
          isAction: true,
        });
      }
    } else if (first === 'roles') {
      segments.push({
        label: 'Manajemen User',
        shortCode: 'Users',
        to: '/auth/login/users',
      });
      segments.push({
        label: 'Hak Akses & Role',
        shortCode: 'Roles',
      });
    } else if (first === 'sessions') {
      segments.push({
        label: 'Manajemen User',
        shortCode: 'Users',
        to: '/auth/login/users',
      });
      segments.push({
        label: 'Sesi Aktif',
        shortCode: 'Sessions',
      });
    } else if (first === 'approvals') {
      segments.push({
        label: 'Approvals',
        shortCode: 'Approvals',
      });
    } else if (first === 'settings') {
      segments.push({
        label: 'White Label',
        shortCode: 'Settings',
      });
    } else if (first === 'salespage-settings') {
      segments.push({
        label: 'Setting Salespage',
        shortCode: 'Setting Salespage',
      });
    } else if (first === 'services') {
      segments.push({
        label: 'Informasi Layanan',
        shortCode: 'Services',
        to: '/auth/login/services/dashboard',
      });
      if (second === 'dashboard') {
        segments.push({
          label: 'Dashboard Layanan',
          shortCode: 'Dashboard',
        });
      } else if (second === 'catalog') {
        segments.push({
          label: 'Katalog Layanan',
          shortCode: 'Catalog',
        });
      } else if (second === 'checkout') {
        segments.push({
          label: 'Katalog Layanan',
          shortCode: 'Catalog',
          to: '/auth/login/services/catalog',
        });
        segments.push({
          label: 'Checkout',
          shortCode: 'Checkout',
          isAction: true,
        });
      } else if (second === 'my') {
        segments.push({
          label: 'Layanan Saya',
          shortCode: 'My Services',
        });
      }
    } else if (first === 'invoices') {
      segments.push({
        label: 'Informasi Layanan',
        shortCode: 'Services',
        to: '/auth/login/services/dashboard',
      });
      if (second === 'history') {
        segments.push({
          label: 'Riwayat Invoice',
          shortCode: 'History',
        });
      } else {
        segments.push({
          label: 'Invoice Saya',
          shortCode: 'Invoices',
        });
      }
    } else if (first === 'admin') {
      segments.push({
        label: 'Admin Panel',
        shortCode: 'Admin',
        to: '/auth/login/admin/services',
      });
      if (second === 'services') {
        segments.push({ label: 'Kelola Layanan', shortCode: 'Services' });
      } else if (second === 'invoice') {
        segments.push({ label: 'Payment Receive', shortCode: 'Payment Receive' });
      } else if (second === 'settings') {
        segments.push({ label: 'Pengaturan Sistem', shortCode: 'Settings' });
      } else if (second === 'calendar') {
        segments.push({ label: 'Kalender Acara Global', shortCode: 'Calendar' });
      } else if (second === 'wa-templates') {
        segments.push({ label: 'Template WhatsApp', shortCode: 'WA Templates' });
      } else if (second === 'e-invitation-templates') {
        segments.push({ label: 'Template E-Invitation', shortCode: 'E-Invite Templates' });
      } else if (second === 'greeting-templates') {
        segments.push({ label: 'Template Layar Sapa', shortCode: 'Greeting Templates' });
      } else if (second === 'sessions') {
        segments.push({ label: 'Sesi Aktif', shortCode: 'Sessions' });
      }
    } else if (first === 'wedding-planner') {
      segments.push({
        label: 'Wedding Planner',
        shortCode: 'Wedding Planner',
        to: second ? '/auth/login/wedding-planner' : undefined,
      });
      if (second === 'checklist') {
        segments.push({ label: 'Checklist & Tugas', shortCode: 'Checklist' });
      } else if (second === 'vendors') {
        segments.push({ label: 'Vendor & Kontrak', shortCode: 'Vendors' });
      } else if (second === 'budget') {
        segments.push({ label: 'Anggaran & Pembayaran', shortCode: 'Budget' });
      } else if (second === 'rundown') {
        segments.push({ label: 'Rundown Hari-H', shortCode: 'Rundown' });
      } else if (second === 'seating') {
        segments.push({ label: 'Denah Meja & Tamu', shortCode: 'Seating' });
      }
    } else if (first === 'media') {
      segments.push({
        label: 'Media Library',
        shortCode: 'Media',
      });
    } else if (first === 'changelog') {
      segments.push({
        label: 'Changelog',
        shortCode: 'Changelog',
      });
    } else if (first === 'profile') {
      segments.push({
        label: 'Profil Saya',
        shortCode: 'Profile',
      });
    }
  }

  if (subPageEntries.length > 0) {
    const baseSegment = segments[segments.length - 1];
    if (baseSegment && !baseSegment.onClick && baseSegment.to !== location.pathname) {
      baseSegment.onClick = () => {
        [...subPageEntries].reverse().forEach((entry) => entry.onBack());
      };
    }

    subPageEntries.forEach((entry, entryIdx) => {
      if (entry.label) {
        segments.push({
          label: entry.label,
          shortCode: entry.id,
          isAction: true,
          onClick:
            entryIdx < subPageEntries.length - 1
              ? () => {
                  for (let i = subPageEntries.length - 1; i > entryIdx; i--) {
                    subPageEntries[i].onBack();
                  }
                }
              : undefined,
        });
      }
    });
  }

  const topSubPage = subPageEntries.length > 0 ? subPageEntries[subPageEntries.length - 1] : null;
  const routeReturnTo = (location.state as { returnTo?: string } | null)?.returnTo;
  const parentSegment = segments.length > 1 ? segments[segments.length - 2] : null;
  const canRouteBack =
    Boolean(routeReturnTo) ||
    Boolean(parentSegment?.to && parentSegment.to !== location.pathname && segments.length > 2);

  const handleBackClick = () => {
    if (topSubPage) {
      topSubPage.onBack();
      return;
    }
    if (routeReturnTo) {
      navigate(routeReturnTo);
      return;
    }
    if (parentSegment?.to) {
      navigate(parentSegment.to);
    }
  };

  return (
    <div className="mb-4 flex items-center justify-between gap-2">
      <nav aria-label="Breadcrumb" className="flex items-center flex-wrap gap-1.5 text-sm">
        {segments.map((seg, idx) => {
          const isLast = idx === segments.length - 1;
          const isFirst = idx === 0;

          return (
            <React.Fragment key={`${seg.shortCode}-${idx}`}>
              {idx > 0 && (
                <ChevronRight className="w-4 h-4 text-gray-400 shrink-0" />
              )}
              {seg.onClick && !isLast ? (
                <button
                  type="button"
                  onClick={seg.onClick}
                  className="inline-flex items-center gap-1.5 font-medium text-gray-500 hover:text-[#8C3A50] transition-colors cursor-pointer"
                >
                  {isFirst && <Home className="w-4 h-4 text-gray-400 shrink-0" />}
                  <span>{seg.label}</span>
                </button>
              ) : seg.to && !isLast ? (
                <Link
                  to={seg.to}
                  className="inline-flex items-center gap-1.5 font-medium text-gray-500 hover:text-[#8C3A50] transition-colors"
                >
                  {isFirst && <Home className="w-4 h-4 text-gray-400 shrink-0" />}
                  <span>{seg.label}</span>
                </Link>
              ) : (
                <span className="inline-flex items-center gap-1.5 font-semibold text-gray-900">
                  {isFirst && <Home className="w-4 h-4 text-[#8C3A50] shrink-0" />}
                  <span>{seg.label}</span>
                </span>
              )}
            </React.Fragment>
          );
        })}
      </nav>

      {(topSubPage || canRouteBack) && (
        <button
          type="button"
          onClick={handleBackClick}
          className="inline-flex items-center gap-1 text-xs font-medium text-gray-500 hover:text-[#8C3A50] transition-colors cursor-pointer shrink-0"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Kembali</span>
        </button>
      )}
    </div>
  );
}
