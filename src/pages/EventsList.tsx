import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../AuthContext';
import { collection, query, getDocs, where, addDoc, setDoc, serverTimestamp, deleteDoc, doc, updateDoc, deleteField, runTransaction, onSnapshot } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { EventRecord, Client, User, EInviteTemplate, GreetingScreenTemplate, GreetingPhotoStyle, SeatingTable, Guest } from '../types';
import { parseFirestoreDate, canUserAccessEvent, canUserCreateEvent, getUserBusinessId, getRoleLabel, isPartnerBusinessRegistered, isSelfRegisteredClient, isVendorManagedClient, resolveMediaUrl, DEFAULT_EVENT_ACTIVE_DAYS, computeDefaultActiveUntil, resolveEventActiveUntil, getDaysRemaining, isEventExpired, isEventInactiveOrExpired, formatDateInputYMD } from '../lib/utils';
import { format } from 'date-fns';
import { Link, useNavigate, useLocation, useParams } from 'react-router-dom';
import { Plus, Image as ImageIcon, Trash2, Edit, ScanLine, Eye, ArrowUp, ArrowDown, Gift, Building2, Lock, Sparkles, Check, MapPin, ExternalLink, Crown, Users, Search, X, Armchair, Monitor, Send, Clock, AlertTriangle, RefreshCw } from 'lucide-react';
import { MediaUploader } from '../components/media/MediaUploader';
import { EInvitationCard, splitCoupleNames } from '../components/EInvitationCard';
import { GreetingScreenCanvas } from '../components/GreetingScreenCanvas';
import { eInviteTemplateService, DEFAULT_EINVITE_TEMPLATES } from '../services/eInviteTemplateService';
import { greetingTemplateService, DEFAULT_GREETING_TEMPLATES } from '../services/greetingTemplateService';
import { showAlert, showConfirm, showCancelAlert } from '../lib/alerts';
import { DateRangeFilterBar, isWithinDateRange } from '../components/DateRangeFilterBar';
import { useRegisterSubPageNav } from '../lib/subPageNav';

export default function EventsList() {
  const { appUser } = useAuth();
  const [events, setEvents] = useState<EventRecord[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [vendorById, setVendorById] = useState<Record<string, { name: string; logoUrl?: string }>>({});
  const [loading, setLoading] = useState(true);

  const [lastVisible, setLastVisible] = useState<any>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  // Table Search, Filter & Pagination State
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'draft' | 'expired'>('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [itemsPerPage, setItemsPerPage] = useState<number>(10);
  const [currentPage, setCurrentPage] = useState<number>(1);

  const [isCreating, setIsCreating] = useState(false);
  const [isPartnerNoticeOpen, setIsPartnerNoticeOpen] = useState(false);
  const [ownerBusinessProfile, setOwnerBusinessProfile] = useState<Partial<User> | null>(null);
  const [activeTab, setActiveTab] = useState<'info' | 'frame' | 'categories' | 'theme' | 'einvite' | 'tables'>('info');
  
  // Event Form State
  const [newEventTitle, setNewEventTitle] = useState('');
  const [newEventCoupleName, setNewEventCoupleName] = useState('');
  const [newEventDate, setNewEventDate] = useState('');
  const [newEventTime, setNewEventTime] = useState('');
  const [newEventLocation, setNewEventLocation] = useState('');
  const [newEventDigitalInviteLink, setNewEventDigitalInviteLink] = useState('');
  const [newEventFrame, setNewEventFrame] = useState('');
  const [newEventThumbnail, setNewEventThumbnail] = useState('');
  const [newEventTheme, setNewEventTheme] = useState('default');
  const [newEventDisableTicketRsvpForm, setNewEventDisableTicketRsvpForm] = useState(false);
  const [newEventClientId, setNewEventClientId] = useState('');
  const [newEventActiveUntil, setNewEventActiveUntil] = useState('');
  const [guestCategories, setGuestCategories] = useState<string[]>(['VIP', 'Keluarga', 'Reguler']);
  const [newCategory, setNewCategory] = useState('');
  const [invitationTypes, setInvitationTypes] = useState<string[]>(['Undangan Fisik', 'Undangan Cetak', 'Undangan Digital']);
  const [newInvitationType, setNewInvitationType] = useState('');
  const [sessions, setSessions] = useState<string[]>(['Akad Nikah', 'Resepsi']);
  const [newSession, setNewSession] = useState('');
  const [editingEventId, setEditingEventId] = useState<string | null>(null);

  // E-Invitation Tab State
  const [eInviteTemplates, setEInviteTemplates] = useState<EInviteTemplate[]>(DEFAULT_EINVITE_TEMPLATES);
  const [selectedEInviteTemplateId, setSelectedEInviteTemplateId] = useState<string>('default-blush-arch');
  const [selectedEInviteTemplateUrl, setSelectedEInviteTemplateUrl] = useState<string>('');
  const [eInviteHeaderText, setEInviteHeaderText] = useState<string>('THE WEDDING OF');
  const [eInviteGroomName, setEInviteGroomName] = useState<string>('');
  const [eInviteBrideName, setEInviteBrideName] = useState<string>('');
  const [eInviteVenueName, setEInviteVenueName] = useState<string>('');
  const [eInviteVenueAddress, setEInviteVenueAddress] = useState<string>('');
  const [eInviteMapsUrl, setEInviteMapsUrl] = useState<string>('');
  const [eInviteGreetingText, setEInviteGreetingText] = useState<string>(
    'Dengan hormat, kami mengundang Bapak/Ibu/Saudara/i untuk hadir dalam acara pernikahan kami.'
  );
  const [eInviteFooterText, setEInviteFooterText] = useState<string>('ATAS KEHADIRAN DAN DOA RESTUNYA');
  const [eInviteMode, setEInviteMode] = useState<'full' | 'compact'>('full');
  const [isQuickUploadingTemplate, setIsQuickUploadingTemplate] = useState(false);
  const [quickTemplateName, setQuickTemplateName] = useState('');
  const [quickTemplateUrl, setQuickTemplateUrl] = useState('');
  const [quickTemplateKey, setQuickTemplateKey] = useState('');

  // Layar Sapa (Greeting Screen) Tab State
  const [greetingTemplates, setGreetingTemplates] = useState<GreetingScreenTemplate[]>(DEFAULT_GREETING_TEMPLATES);
  const [selectedGreetingTemplateId, setSelectedGreetingTemplateId] = useState<string>('default-blush-stage');
  const [selectedGreetingTemplateUrl, setSelectedGreetingTemplateUrl] = useState<string>('');
  const [greetingCouplePhotoUrl, setGreetingCouplePhotoUrl] = useState<string>('');
  const [greetingPhotoStyle, setGreetingPhotoStyle] = useState<GreetingPhotoStyle>('curved_split');
  const [greetingUseThumbnailFallback, setGreetingUseThumbnailFallback] = useState<boolean>(true);
  const [greetingAutoRemoveBg, setGreetingAutoRemoveBg] = useState<boolean>(false);
  const [greetingHeaderText, setGreetingHeaderText] = useState<string>('DI ACARA PERNIKAHAN');
  const [greetingGroomName, setGreetingGroomName] = useState<string>('');
  const [greetingBrideName, setGreetingBrideName] = useState<string>('');
  const [greetingWelcomeSubtext, setGreetingWelcomeSubtext] = useState<string>('BAPAK/IBU');
  const [greetingTimeText, setGreetingTimeText] = useState<string>('10.00 WIB');
  const [greetingVenueTitle, setGreetingVenueTitle] = useState<string>('');
  const [greetingVenueSubtitle, setGreetingVenueSubtitle] = useState<string>('');
  const [greetingFooterText, setGreetingFooterText] = useState<string>('Terima kasih atas kehadiran dan doa restunya.');
  const [greetingShowLogo, setGreetingShowLogo] = useState<boolean>(true);
  const [greetingShowFooterStrip, setGreetingShowFooterStrip] = useState<boolean>(true);
  const [greetingPreviewMode, setGreetingPreviewMode] = useState<'welcome' | 'standby'>('welcome');
  const [greetingPreviewGuestName, setGreetingPreviewGuestName] = useState<string>('Iklas Padli');
  const [isQuickUploadingGreetingTemplate, setIsQuickUploadingGreetingTemplate] = useState(false);
  const [quickGreetingTemplateName, setQuickGreetingTemplateName] = useState('');
  const [quickGreetingTemplateUrl, setQuickGreetingTemplateUrl] = useState('');
  const [quickGreetingTemplateKey, setQuickGreetingTemplateKey] = useState('');

  // Manajemen Meja (Beta) State
  const [seatingTables, setSeatingTables] = useState<SeatingTable[]>([]);
  const [newTableName, setNewTableName] = useState('');
  const [newTableZone, setNewTableZone] = useState<'VVIP' | 'VIP' | 'Keluarga' | 'Reguler'>('VIP');
  const [newTableCapacity, setNewTableCapacity] = useState<string>('10');
  const [newTableShape, setNewTableShape] = useState<'round' | 'long'>('round');
  const [newTableLocationNote, setNewTableLocationNote] = useState('');
  const [modalEventGuests, setModalEventGuests] = useState<Guest[]>([]);
  const [loadingModalGuests, setLoadingModalGuests] = useState(false);
  const [tableGuestSearch, setTableGuestSearch] = useState('');
  const [tableGuestFilter, setTableGuestFilter] = useState<'all' | 'vip_vvip' | 'unassigned' | 'assigned'>('vip_vvip');
  const [updatingGuestSeatId, setUpdatingGuestSeatId] = useState<string | null>(null);

  useEffect(() => {
    eInviteTemplateService.getTemplates().then((list) => {
      setEInviteTemplates(list);
      const def = list.find((t) => t.isDefault) || list[0];
      if (def && !editingEventId) {
        setSelectedEInviteTemplateId(def.id);
        setSelectedEInviteTemplateUrl(def.imageUrl || '');
      }
    });
    greetingTemplateService.getTemplates().then((list) => {
      setGreetingTemplates(list);
      const def = list.find((t) => t.isDefault) || list[0];
      if (def && !editingEventId) {
        setSelectedGreetingTemplateId(def.id);
        setSelectedGreetingTemplateUrl(def.imageUrl || '');
      }
    });
  }, [editingEventId]);

  const resetForm = () => {
    setNewEventTitle('');
    setNewEventCoupleName('');
    setNewEventDate('');
    setNewEventTime('');
    setNewEventLocation('');
    setNewEventDigitalInviteLink('');
    setNewEventFrame('');
    setNewEventThumbnail('');
    setNewEventTheme('default');
    setNewEventDisableTicketRsvpForm(false);
    setNewEventClientId('');
    setNewEventActiveUntil(computeDefaultActiveUntil(new Date(), DEFAULT_EVENT_ACTIVE_DAYS));
    setGuestCategories(['VIP', 'Keluarga', 'Reguler']);
    setNewCategory('');
    setInvitationTypes(['Undangan Fisik', 'Undangan Cetak', 'Undangan Digital']);
    setNewInvitationType('');
    setSessions(['Akad Nikah', 'Resepsi']);
    setNewSession('');
    const defTpl = eInviteTemplates.find((t) => t.isDefault) || eInviteTemplates[0] || DEFAULT_EINVITE_TEMPLATES[0];
    setSelectedEInviteTemplateId(defTpl.id);
    setSelectedEInviteTemplateUrl(defTpl.imageUrl || '');
    setEInviteHeaderText('THE WEDDING OF');
    setEInviteGroomName('');
    setEInviteBrideName('');
    setEInviteVenueName('');
    setEInviteVenueAddress('');
    setEInviteMapsUrl('');
    setEInviteGreetingText('Dengan hormat, kami mengundang Bapak/Ibu/Saudara/i untuk hadir dalam acara pernikahan kami.');
    setEInviteFooterText('ATAS KEHADIRAN DAN DOA RESTUNYA');
    setEInviteMode('full');
    setIsQuickUploadingTemplate(false);
    const defGreetTpl = greetingTemplates.find((t) => t.isDefault) || greetingTemplates[0] || DEFAULT_GREETING_TEMPLATES[0];
    setSelectedGreetingTemplateId(defGreetTpl.id);
    setSelectedGreetingTemplateUrl(defGreetTpl.imageUrl || '');
    setGreetingCouplePhotoUrl('');
    setGreetingPhotoStyle('curved_split');
    setGreetingUseThumbnailFallback(true);
    setGreetingAutoRemoveBg(false);
    setGreetingHeaderText('DI ACARA PERNIKAHAN');
    setGreetingGroomName('');
    setGreetingBrideName('');
    setGreetingWelcomeSubtext('BAPAK/IBU');
    setGreetingTimeText('10.00 WIB');
    setGreetingVenueTitle('');
    setGreetingVenueSubtitle('');
    setGreetingFooterText('Terima kasih atas kehadiran dan doa restunya.');
    setGreetingShowLogo(true);
    setGreetingShowFooterStrip(true);
    setGreetingPreviewMode('welcome');
    setIsQuickUploadingGreetingTemplate(false);
    setSeatingTables([]);
    setNewTableName('');
    setNewTableZone('VIP');
    setNewTableCapacity('10');
    setNewTableShape('round');
    setNewTableLocationNote('');
    setModalEventGuests([]);
    setTableGuestSearch('');
    setTableGuestFilter('vip_vvip');
    setEditingEventId(null);
    setActiveTab('info');
  };

  const isPartnerVerified = isPartnerBusinessRegistered(appUser, ownerBusinessProfile);

  const openCreateModal = () => {
    if (!canUserCreateEvent(appUser)) {
      showAlert('Akses Ditolak', 'Role Anda tidak memiliki akses untuk membuat acara baru.', 'warning');
      return;
    }

    // Check if Partner / Owner / Admin has a verified Business Profile (Nama Usaha + Alamat Lengkap) registered by Super Admin
    if (appUser && ['owner', 'partner', 'admin'].includes(appUser.role) && !isPartnerVerified) {
      setIsPartnerNoticeOpen(true);
      return;
    }

    let hasAccess = false;

    if (appUser?.role === 'superadmin' || appUser?.role === 'owner' || appUser?.role === 'admin' || appUser?.allowManualEvent || appUser?.eventManual) {
      hasAccess = true;
    } else {
      const userEventCredit = appUser?.eventCredit !== undefined ? appUser.eventCredit : (appUser?.eventQuota || 0);
      if (userEventCredit > 0) {
        hasAccess = true;
      }
    }

    if (!hasAccess) {
       showAlert(
         'Kuota Acara Belum Tersedia',
         isSelfRegisteredClient(appUser)
           ? 'Untuk membuat acara pernikahan Anda sendiri, silakan lakukan Top-Up Paket layanan terlebih dahulu.'
           : 'Anda tidak memiliki kuota acara. Silakan hubungi Super Admin atau beli layanan terlebih dahulu.',
         'warning'
       );
       navigate('/auth/login/services/catalog');
       return;
    }

    resetForm();
    if (isSelfRegisteredClient(appUser)) {
      setNewEventClientId(appUser?.clientId || appUser?.id || '');
    } else if (clients.length > 0) {
      setNewEventClientId(clients[0].id!);
    }
    setIsCreating(true);
    if (!location.pathname.endsWith('/events/add')) {
      navigate('/auth/login/events/add');
    }
  };

  const closeEventModal = (showCancel = false) => {
    setIsCreating(false);
    const stateReturnTo = (location.state as { returnTo?: string } | null)?.returnTo;
    const fallbackReturnTo =
      editingEventId &&
      (location.pathname.endsWith('/info') ||
        location.pathname.endsWith('/tables') ||
        location.pathname.endsWith('/rsvp-theme'))
        ? `/auth/login/events/${editingEventId}`
        : undefined;
    const returnTo = stateReturnTo || fallbackReturnTo;
    if (returnTo) {
      navigate(returnTo, { replace: true });
    } else if (location.pathname !== '/auth/login/events') {
      navigate('/auth/login/events');
    }
    if (showCancel) {
      showCancelAlert(editingEventId ? 'Perubahan data acara telah dibatalkan.' : 'Pembuatan acara baru telah dibatalkan.');
    }
  };

  const populateEditModal = (
    event: EventRecord,
    initialTab: 'info' | 'frame' | 'categories' | 'theme' | 'einvite' | 'tables' = 'categories'
  ) => {
    setEditingEventId(event.id || null);
    setNewEventTitle(event.title);
    setNewEventCoupleName(event.coupleName || '');
    setNewEventDate(event.date);
    setNewEventTime(event.time || '');
    setNewEventLocation(event.location || '');
    setNewEventDigitalInviteLink(event.digitalInviteLink || '');
    setNewEventFrame(event.frameOverlayUrl || '');
    setNewEventThumbnail(event.thumbnailUrl || '');
    setNewEventTheme(event.rsvpTheme || 'default');
    setNewEventDisableTicketRsvpForm(event.disableTicketRsvpForm || false);
    setNewEventClientId(event.clientId || '');
    const resolvedActive = resolveEventActiveUntil(event);
    setNewEventActiveUntil(
      resolvedActive
        ? formatDateInputYMD(resolvedActive)
        : computeDefaultActiveUntil(event.createdAt || new Date(), DEFAULT_EVENT_ACTIVE_DAYS)
    );
    setGuestCategories(event.guestCategories || []);
    setNewCategory('');
    setInvitationTypes(event.invitationTypes && event.invitationTypes.length > 0 ? event.invitationTypes : ['Undangan Fisik', 'Undangan Cetak', 'Undangan Digital']);
    setNewInvitationType('');
    setSessions(event.sessions || []);
    setNewSession('');
    const defTpl = eInviteTemplates.find((t) => t.isDefault) || eInviteTemplates[0] || DEFAULT_EINVITE_TEMPLATES[0];
    setSelectedEInviteTemplateId(event.eInviteTemplateId || defTpl.id);
    setSelectedEInviteTemplateUrl(event.eInviteTemplateUrl || '');
    setEInviteHeaderText(event.eInviteHeaderText || 'THE WEDDING OF');
    const parsedCouple = splitCoupleNames(
      event.coupleName,
      event.eInviteGroomName || event.greetingGroomName,
      event.eInviteBrideName || event.greetingBrideName,
      event.title
    );
    const unifiedCouple =
      event.coupleName ||
      (parsedCouple.groom && parsedCouple.bride
        ? `${parsedCouple.groom} & ${parsedCouple.bride}`
        : '');
    setNewEventCoupleName(unifiedCouple);
    const unifiedVenueName =
      event.location || event.eInviteVenueName || event.greetingVenueTitle || '';
    setNewEventLocation(unifiedVenueName);
    const unifiedVenueAddress =
      event.eInviteVenueAddress || event.greetingVenueSubtitle || '';
    setEInviteGroomName(parsedCouple.groom || '');
    setEInviteBrideName(parsedCouple.bride || '');
    setEInviteVenueName(unifiedVenueName);
    setEInviteVenueAddress(unifiedVenueAddress);
    setEInviteMapsUrl(event.eInviteMapsUrl || event.mapsUrl || '');
    setEInviteGreetingText(
      event.eInviteGreetingText ||
        'Dengan hormat, kami mengundang Bapak/Ibu/Saudara/i untuk hadir dalam acara pernikahan kami.'
    );
    setEInviteFooterText(event.eInviteFooterText || 'ATAS KEHADIRAN DAN DOA RESTUNYA');
    setEInviteMode(event.eInviteMode || 'full');
    setIsQuickUploadingTemplate(false);
    const defGreetTpl = greetingTemplates.find((t) => t.isDefault) || greetingTemplates[0] || DEFAULT_GREETING_TEMPLATES[0];
    setSelectedGreetingTemplateId(event.greetingTemplateId || defGreetTpl.id);
    setSelectedGreetingTemplateUrl(event.greetingTemplateUrl || '');
    setGreetingCouplePhotoUrl(event.greetingCouplePhotoUrl || '');
    const initialPhotoStyle: GreetingPhotoStyle =
      event.greetingPhotoStyle || 'curved_split';
    setGreetingPhotoStyle(initialPhotoStyle);
    setGreetingUseThumbnailFallback(event.greetingUseThumbnailFallback !== false);
    setGreetingAutoRemoveBg(initialPhotoStyle === 'cutout');
    setGreetingHeaderText(
      event.greetingHeaderText && event.greetingHeaderText !== 'WELCOME TO THE WEDDING OF'
        ? event.greetingHeaderText
        : 'DI ACARA PERNIKAHAN'
    );
    setGreetingGroomName(parsedCouple.groom || '');
    setGreetingBrideName(parsedCouple.bride || '');
    setGreetingWelcomeSubtext(
      event.greetingWelcomeSubtext && event.greetingWelcomeSubtext !== 'Selamat Datang, Bapak/Ibu/Saudara/i:'
        ? event.greetingWelcomeSubtext
        : 'BAPAK/IBU'
    );
    setGreetingTimeText(event.time || event.greetingTimeText || '10.00 WIB');
    setGreetingVenueTitle(unifiedVenueName);
    setGreetingVenueSubtitle(unifiedVenueAddress);
    setGreetingFooterText(event.greetingFooterText || 'Terima kasih atas kehadiran dan doa restunya.');
    setGreetingShowLogo(true);
    setGreetingShowFooterStrip(event.greetingShowFooterStrip !== false);
    setGreetingPreviewMode('welcome');
    setIsQuickUploadingGreetingTemplate(false);
    setSeatingTables(Array.isArray(event.seatingTables) ? event.seatingTables : []);
    setNewTableName('');
    setNewTableZone('VIP');
    setNewTableCapacity('10');
    setNewTableShape('round');
    setNewTableLocationNote('');
    setTableGuestSearch('');
    setTableGuestFilter('vip_vvip');
    setActiveTab(initialTab);
    setIsCreating(true);

    if (event.id) {
      setLoadingModalGuests(true);
      getDocs(collection(db, 'events', event.id, 'guests'))
        .then((snap) => {
          const list = snap.docs.map((d) => ({ id: d.id, ...d.data() } as Guest));
          setModalEventGuests(list);
        })
        .catch(() => setModalEventGuests([]))
        .finally(() => setLoadingModalGuests(false));
    } else {
      setModalEventGuests([]);
    }
  };

  const openEditModal = (
    event: EventRecord,
    initialTab: 'info' | 'frame' | 'categories' | 'theme' | 'einvite' | 'tables' = 'categories'
  ) => {
    if (appUser?.role !== 'superadmin' && isEventInactiveOrExpired(event)) {
      showAlert(
        'Acara Terkunci',
        'Masa aktif acara telah berakhir / berstatus Draft. Silakan lakukan Top-Up Paket terlebih dahulu untuk mengedit acara ini.',
        'warning'
      );
      return;
    }
    populateEditModal(event, initialTab);
    if (event.id) {
      navigate(
        initialTab === 'tables'
          ? `/auth/login/events/${event.id}/tables`
          : initialTab === 'info'
          ? `/auth/login/events/${event.id}/info`
          : initialTab === 'theme'
          ? `/auth/login/events/${event.id}/rsvp-theme`
          : `/auth/login/events/${event.id}/edit`
      );
    }
  }; // Used the same modal

  const navigate = useNavigate();
  const location = useLocation();
  const { eventId: routeEventId } = useParams<{ eventId?: string }>();

  // Sync URL sub-routes (/events/add, /events/:eventId/edit, /events/:eventId/tables) with modal state
  useEffect(() => {
    if (loading) return;
    const path = location.pathname;
    if (path.endsWith('/events/add')) {
      if (!canUserCreateEvent(appUser)) {
        navigate('/auth/login/events', { replace: true });
        return;
      }
      const hasUnlimited =
        appUser?.role === 'superadmin' ||
        appUser?.role === 'owner' ||
        appUser?.role === 'admin' ||
        appUser?.allowManualEvent ||
        appUser?.eventManual;
      const userEventCredit =
        appUser?.eventCredit !== undefined ? appUser.eventCredit : (appUser?.eventQuota || 0);
      if (!hasUnlimited && userEventCredit <= 0) {
        showAlert(
          'Kuota Acara Belum Tersedia',
          isSelfRegisteredClient(appUser)
            ? 'Untuk membuat acara pernikahan Anda sendiri, silakan lakukan Top-Up Paket layanan terlebih dahulu.'
            : 'Anda tidak memiliki kuota acara. Silakan beli layanan terlebih dahulu.',
          'warning'
        );
        navigate('/auth/login/services/catalog', { replace: true });
        return;
      }
      if (!isCreating || editingEventId !== null) {
        resetForm();
        if (isSelfRegisteredClient(appUser)) {
          setNewEventClientId(appUser?.clientId || appUser?.id || '');
        } else if (clients.length > 0) {
          setNewEventClientId(clients[0].id!);
        }
        setIsCreating(true);
      }
    } else if (
      routeEventId &&
      (path.endsWith('/edit') ||
        path.endsWith('/tables') ||
        path.endsWith('/info') ||
        path.endsWith('/rsvp-theme'))
    ) {
      const targetTab: 'info' | 'categories' | 'theme' | 'tables' = path.endsWith('/tables')
        ? 'tables'
        : path.endsWith('/info')
        ? 'info'
        : path.endsWith('/rsvp-theme')
        ? 'theme'
        : 'categories';
      const found = events.find(ev => ev.id === routeEventId);
      if (found) {
        if (appUser?.role !== 'superadmin' && isEventInactiveOrExpired(found)) {
          setIsCreating(false);
          navigate('/auth/login/events', { replace: true });
          showAlert(
            'Acara Terkunci',
            'Masa aktif acara telah berakhir / berstatus Draft. Silakan lakukan Top-Up Paket terlebih dahulu untuk mengedit acara ini.',
            'warning'
          );
          return;
        }
        if (!isCreating || editingEventId !== found.id) {
          populateEditModal(found, targetTab);
        } else if (path.endsWith('/tables') && activeTab !== 'tables') {
          setActiveTab('tables');
        } else if (path.endsWith('/info') && activeTab !== 'info') {
          setActiveTab('info');
        } else if (path.endsWith('/rsvp-theme') && activeTab !== 'theme') {
          setActiveTab('theme');
        } else if (
          path.endsWith('/edit') &&
          (activeTab === 'info' || activeTab === 'tables' || activeTab === 'theme')
        ) {
          setActiveTab('categories');
        }
      }
    } else if (path === '/auth/login/events' && isCreating) {
      setIsCreating(false);
    }
  }, [location.pathname, routeEventId, events, loading, appUser?.role]);

  useEffect(() => {
    let unsubscribeEvents: () => void;
    let unsubscribeClients: () => void;

    const fetchEventsAndClients = async () => {
      try {
        const eventsRef = collection(db, 'events');
        const clientsRef = collection(db, 'clients');
        let q = query(eventsRef);
        let cQuery = query(clientsRef);
        
        if (appUser?.role === 'client') {
          const targetClientId = appUser?.clientId || appUser?.id || '';
          if (!targetClientId) {
            setEvents([]);
            setLoading(false);
            return;
          }
          q = query(eventsRef, where('clientId', '==', targetClientId));
        }

        const { getDocs, getDoc, limit } = await import('firebase/firestore');

        let clientsData: Client[] = [];
        const myBizIds = new Set<string>(
          [appUser?.id, appUser?.partnerId, getUserBusinessId(appUser)].filter(Boolean) as string[]
        );
        const myClientIds = new Set<string>();

        const vendorMap: Record<string, { name: string; logoUrl?: string }> = {};

        if (appUser?.role !== 'client' && appUser?.role !== 'staff') {
          try {
            const [snapClients, snapUsers] = await Promise.all([
              getDocs(cQuery),
              getDocs(collection(db, 'users')),
            ]);

            const bizUsers = snapUsers.docs
              .map(d => ({ id: d.id, ...(d.data() as Partial<User>) }))
              .filter(u => ['owner', 'partner'].includes(u.role || ''));

            bizUsers.forEach(u => {
              const info = {
                name: (u.businessName || u.brandName || u.name || 'Vendor').trim(),
                logoUrl: u.logoUrl || u.brandLogo || undefined,
              };
              if (u.id) vendorMap[u.id] = info;
              if (u.partnerId) vendorMap[u.partnerId] = info;
            });

            snapUsers.docs.forEach(uDoc => {
              const u = uDoc.data() as Partial<User>;
              if (!vendorMap[uDoc.id]) {
                const parentInfo =
                  (u.partnerId && vendorMap[u.partnerId]) ||
                  (u.createdBy && vendorMap[u.createdBy]);
                if (parentInfo) {
                  vendorMap[uDoc.id] = parentInfo;
                } else if (u.businessName || u.brandName) {
                  vendorMap[uDoc.id] = {
                    name: (u.businessName || u.brandName || u.name || '').trim(),
                    logoUrl: u.logoUrl || u.brandLogo || undefined,
                  };
                }
              }
            });

            if (appUser && ['owner', 'partner', 'admin'].includes(appUser.role)) {
              snapUsers.docs.forEach(uDoc => {
                const u = uDoc.data() as User;
                if (
                  (u.partnerId && myBizIds.has(u.partnerId)) ||
                  (u.createdBy && myBizIds.has(u.createdBy)) ||
                  myBizIds.has(uDoc.id)
                ) {
                  myBizIds.add(uDoc.id);
                  if (u.partnerId) myBizIds.add(u.partnerId);
                }
              });

              const targetOwnerId = appUser.role === 'admin' ? (appUser.partnerId || '') : (appUser.id || '');
              if (targetOwnerId) {
                const foundOwner = snapUsers.docs.find(d => d.id === targetOwnerId || d.data()?.partnerId === targetOwnerId);
                if (foundOwner) {
                  setOwnerBusinessProfile({ id: foundOwner.id, ...(foundOwner.data() as User) });
                } else {
                  const ownerSnap = await getDoc(doc(db, 'users', targetOwnerId));
                  if (ownerSnap.exists()) {
                    setOwnerBusinessProfile({ id: ownerSnap.id, ...(ownerSnap.data() as User) });
                  }
                }
              }

              const ownVendorInfo =
                vendorMap[targetOwnerId] ||
                (appUser.partnerId ? vendorMap[appUser.partnerId] : undefined) || {
                  name: appUser.businessName || appUser.brandName || appUser.name || 'Vendor',
                  logoUrl: appUser.logoUrl || appUser.brandLogo || undefined,
                };
              myBizIds.forEach(id => {
                if (!vendorMap[id]) vendorMap[id] = ownVendorInfo;
              });
            }

            clientsData = snapClients.docs.map(d => ({ id: d.id, ...d.data() } as Client));
            if (appUser?.role !== 'superadmin' && myBizIds.size > 0) {
              clientsData = clientsData.filter(c => c.partnerId && myBizIds.has(c.partnerId));
            }
            clientsData.forEach(c => {
              if (c.id) myClientIds.add(c.id);
            });
            setClients(clientsData);
          } catch (error) {
            console.error("Error fetching clients for events list:", error);
          }
        } else {
          setClients([]);
          if (appUser?.partnerId) {
            try {
              const pSnap = await getDoc(doc(db, 'users', appUser.partnerId));
              if (pSnap.exists()) {
                const pu = pSnap.data() as Partial<User>;
                const info = {
                  name: (pu.businessName || pu.brandName || pu.name || 'Vendor').trim(),
                  logoUrl: pu.logoUrl || pu.brandLogo || undefined,
                };
                vendorMap[pSnap.id] = info;
                if (pu.partnerId) vendorMap[pu.partnerId] = info;
              }
            } catch {
              // ignore
            }
          }
        }
        setVendorById(vendorMap);

        try {
          const qLimited = query(q, limit(100));
          const snapshot = await getDocs(qLimited);
          const rawData = snapshot.docs.map(d => ({ id: d.id, ...d.data() } as EventRecord));
          const allowedPartnerIds = Array.from(myBizIds);
          const userPrimaryBizId = getUserBusinessId(appUser) || appUser?.id || '';
          const data = rawData.filter(ev => {
            const effectivePartnerId =
              ev.clientId && myClientIds.has(ev.clientId)
                ? userPrimaryBizId
                : ev.partnerId;
            return canUserAccessEvent(appUser, ev.id, effectivePartnerId, allowedPartnerIds);
          });

          // Auto-transition expired published events to draft + backfill default 30-day activeUntil
          const expiredToSync: { id: string; activeUntil: string }[] = [];
          const normalizedData = data.map((ev) => {
            const resolvedExpiry = resolveEventActiveUntil(ev);
            const ymdExpiry = resolvedExpiry ? formatDateInputYMD(resolvedExpiry) : ev.activeUntil;
            const expired = isEventExpired(ev);
            if (expired && ev.status === 'published' && ev.id) {
              expiredToSync.push({
                id: ev.id,
                activeUntil: ymdExpiry || computeDefaultActiveUntil(ev.createdAt || new Date(), DEFAULT_EVENT_ACTIVE_DAYS),
              });
              return {
                ...ev,
                activeUntil: ymdExpiry || ev.activeUntil,
                status: 'draft' as const,
                subscriptionStatus: 'expired' as const,
              };
            }
            return {
              ...ev,
              activeUntil: ev.activeUntil || ymdExpiry,
            };
          });

          setEvents(normalizedData);
          setLastVisible(snapshot.docs[snapshot.docs.length - 1]);
          setHasMore(snapshot.docs.length === 100);
          setLoading(false);

          if (expiredToSync.length > 0) {
            Promise.all(
              expiredToSync.map((item) =>
                updateDoc(doc(db, 'events', item.id), {
                  status: 'draft',
                  subscriptionStatus: 'expired',
                  activeUntil: item.activeUntil,
                  updatedAt: serverTimestamp(),
                }).catch((e) => console.warn('Failed auto-expiring event:', item.id, e))
              )
            );
          }
        } catch(error) {
          handleFirestoreError(error, OperationType.GET, 'events');
          setLoading(false);
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, 'events');
        setLoading(false);
      }
    };

    if (appUser) fetchEventsAndClients();

    return () => {};
  }, [appUser]);

  
  const handleLoadMore = async () => {
    if (!lastVisible || !appUser) return;
    setLoadingMore(true);
    try {
      const { collection, query, getDocs, where, limit, startAfter } = await import('firebase/firestore');
      const eventsRef = collection(db, 'events');
      let q = query(eventsRef);
      if (appUser?.role === 'partner') {
        q = query(eventsRef, where('partnerId', '==', appUser.id || ''));
      } else if (appUser?.role === 'client') {
        const targetClientId = appUser?.clientId || appUser?.id || '';
        q = query(eventsRef, where('clientId', '==', targetClientId));
      }
      const qLimited = query(q, startAfter(lastVisible), limit(50));
      const snapshot = await getDocs(qLimited);
      const rawData = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as EventRecord));
      const data = rawData.filter(ev => canUserAccessEvent(appUser, ev.id, ev.partnerId));
      setEvents(prev => [...prev, ...data]);
      setLastVisible(snapshot.docs[snapshot.docs.length - 1]);
      setHasMore(snapshot.docs.length === 50);
    } catch (error) {
      console.error("Error loading more events", error);
    } finally {
      setLoadingMore(false);
    }
  };

  const handleSaveEvent = async () => {
    if (!appUser || !canUserCreateEvent(appUser)) {
      showAlert('Akses Ditolak', 'Role Anda tidak memiliki akses untuk membuat atau mengubah acara.', 'warning');
      return;
    }
    if (!editingEventId && ['owner', 'partner', 'admin'].includes(appUser.role) && !isPartnerVerified) {
      setIsCreating(false);
      setIsPartnerNoticeOpen(true);
      return;
    }
    const isSelfClient = isSelfRegisteredClient(appUser);
    const effectiveClientId = isSelfClient
      ? (appUser.clientId || appUser.id || '')
      : newEventClientId;

    if (!newEventTitle || !newEventDate || !effectiveClientId) {
      showAlert('Peringatan', isSelfClient ? 'Nama acara dan tanggal wajib diisi.' : 'Nama acara, tanggal, dan client wajib diisi.', 'warning');
      return;
    }

    if (!editingEventId) {
      const hasUnlimited =
        appUser.role === 'superadmin' ||
        appUser.role === 'owner' ||
        appUser.role === 'admin' ||
        appUser.allowManualEvent ||
        appUser.eventManual;
      const currentCredit = appUser.eventCredit !== undefined ? appUser.eventCredit : (appUser.eventQuota || 0);
      if (!hasUnlimited && currentCredit <= 0) {
        showAlert('Kuota Acara Habis', 'Kuota acara Anda sudah habis. Silakan lakukan Top-Up Paket terlebih dahulu.', 'warning');
        navigate('/auth/login/services/catalog');
        return;
      }
    }
    
    const selectedClient = clients.find(c => c.id === effectiveClientId);
    const partnerId = isSelfClient
      ? null
      : (selectedClient?.partnerId || getUserBusinessId(appUser) || appUser.id || 'default-partner');
    
    try {
      const payload: any = {
        title: newEventTitle,
        coupleName: newEventCoupleName,
        date: newEventDate,
        clientId: effectiveClientId,
        ...(isSelfClient
          ? {
              clientUid: appUser.id,
              clientEmail: appUser.email || '',
              includeWeddingPlanner: true,
            }
          : {}),
        updatedAt: serverTimestamp()
      };
      
      if (newEventTime) payload.time = newEventTime;
      else if (editingEventId) payload.time = deleteField();
      
      if (newEventLocation) payload.location = newEventLocation;
      else if (editingEventId) payload.location = deleteField();

      if (newEventDigitalInviteLink) payload.digitalInviteLink = newEventDigitalInviteLink;
      else if (editingEventId) payload.digitalInviteLink = deleteField();
      
      const currentEv = editingEventId ? events.find((e) => e.id === editingEventId) : undefined;
      if (editingEventId && currentEv && appUser?.role !== 'superadmin' && isEventInactiveOrExpired(currentEv)) {
        showAlert(
          'Acara Terkunci',
          'Masa aktif acara telah berakhir / berstatus Draft. Silakan lakukan Top-Up Paket terlebih dahulu untuk memperbarui acara ini.',
          'warning'
        );
        return;
      }

      const resolvedActiveUntil = editingEventId
        ? appUser?.role === 'superadmin'
          ? (newEventActiveUntil ||
              (currentEv ? formatDateInputYMD(resolveEventActiveUntil(currentEv)) : '') ||
              computeDefaultActiveUntil(new Date(), DEFAULT_EVENT_ACTIVE_DAYS))
          : (currentEv?.activeUntil ||
              (currentEv ? formatDateInputYMD(resolveEventActiveUntil(currentEv)) : '') ||
              computeDefaultActiveUntil(new Date(), DEFAULT_EVENT_ACTIVE_DAYS))
        : (appUser?.role === 'superadmin' && newEventActiveUntil
            ? newEventActiveUntil
            : computeDefaultActiveUntil(new Date(), DEFAULT_EVENT_ACTIVE_DAYS));
      payload.activeUntil = resolvedActiveUntil;
      payload.activeDays = DEFAULT_EVENT_ACTIVE_DAYS;

      if (editingEventId) {
        const nextExpired = isEventExpired({ activeUntil: resolvedActiveUntil });
        payload.subscriptionStatus = nextExpired ? 'expired' : 'active';
        if (nextExpired) {
          payload.status = 'draft';
        } else if (appUser?.role === 'superadmin') {
          if (currentEv?.status === 'draft' && currentEv?.subscriptionStatus === 'expired') {
            payload.status = 'published';
          }
        }
      }
      
      if (newEventFrame) payload.frameOverlayUrl = newEventFrame;
      else if (editingEventId) payload.frameOverlayUrl = deleteField();
      
      if (newEventThumbnail) {
        payload.thumbnailUrl = newEventThumbnail;
        payload.eInvitePhotoUrl = newEventThumbnail;
        payload.coverImage = newEventThumbnail;
      } else if (editingEventId) {
        payload.thumbnailUrl = deleteField();
        payload.eInvitePhotoUrl = deleteField();
        payload.coverImage = deleteField();
      }
      
      if (newEventTheme) payload.rsvpTheme = newEventTheme;
      else if (editingEventId) payload.rsvpTheme = deleteField();

      if (newEventDisableTicketRsvpForm !== undefined) payload.disableTicketRsvpForm = newEventDisableTicketRsvpForm;

      if (guestCategories && guestCategories.length > 0) payload.guestCategories = guestCategories;
      else if (editingEventId) payload.guestCategories = deleteField();

      if (invitationTypes && invitationTypes.length > 0) payload.invitationTypes = invitationTypes;
      else if (editingEventId) payload.invitationTypes = deleteField();

      if (sessions && sessions.length > 0) payload.sessions = sessions;
      else if (editingEventId) payload.sessions = deleteField();

      // Master Data from Info Acara (Single Source of Truth for E-Invitation & Layar Sapa)
      const parsedMasterCouple = splitCoupleNames(newEventCoupleName, '', '', newEventTitle);
      const masterGroom = parsedMasterCouple.groom || '';
      const masterBride = parsedMasterCouple.bride || '';
      const masterVenueName = newEventLocation.trim();
      const masterVenueAddress = eInviteVenueAddress.trim();
      const masterMapsUrl = eInviteMapsUrl.trim();
      const rawTimeTrimmed = newEventTime.trim();
      const masterGreetingTime = rawTimeTrimmed
        ? /wib|wita|wit/i.test(rawTimeTrimmed)
          ? rawTimeTrimmed
          : `${rawTimeTrimmed.replace(':', '.')} WIB`
        : '10.00 WIB';

      // Save E-Invitation Settings (Synced with Info Acara)
      payload.eInviteTemplateId = selectedEInviteTemplateId || 'default-blush-arch';
      payload.eInviteTemplateUrl = selectedEInviteTemplateUrl || '';
      payload.eInviteHeaderText = eInviteHeaderText.trim() || 'THE WEDDING OF';
      payload.eInviteGroomName = masterGroom;
      payload.eInviteBrideName = masterBride;
      payload.eInviteVenueName = masterVenueName;
      payload.eInviteVenueAddress = masterVenueAddress;
      payload.eInviteMapsUrl = masterMapsUrl;
      payload.mapsUrl = masterMapsUrl;
      payload.eInviteGreetingText = eInviteGreetingText.trim();
      payload.eInviteFooterText = eInviteFooterText.trim();
      payload.eInviteMode = eInviteMode;

      // Save Layar Sapa (Greeting Screen) Settings (Synced with Info Acara)
      payload.greetingTemplateId = selectedGreetingTemplateId || 'default-blush-stage';
      payload.greetingTemplateUrl = selectedGreetingTemplateUrl || '';
      payload.greetingCouplePhotoUrl = greetingCouplePhotoUrl.trim();
      payload.greetingPhotoStyle = greetingPhotoStyle;
      payload.greetingUseThumbnailFallback = greetingUseThumbnailFallback;
      payload.greetingAutoRemoveBg = greetingPhotoStyle === 'cutout';
      payload.greetingHeaderText = greetingHeaderText.trim() || 'DI ACARA PERNIKAHAN';
      payload.greetingGroomName = masterGroom;
      payload.greetingBrideName = masterBride;
      payload.greetingWelcomeSubtext = greetingWelcomeSubtext.trim() || 'BAPAK/IBU';
      payload.greetingTimeText = masterGreetingTime;
      payload.greetingVenueTitle = masterVenueName;
      payload.greetingVenueSubtitle = masterVenueAddress;
      payload.greetingFooterText = greetingFooterText.trim() || 'Terima kasih atas kehadiran dan doa restunya.';
      payload.greetingShowLogo = true;
      payload.greetingShowFooterStrip = greetingShowFooterStrip;

      payload.seatingTables = seatingTables;
      payload.enableSeatingManagement = seatingTables.length > 0;

      if (editingEventId) {
        await updateDoc(doc(db, 'events', editingEventId), payload);
        // Update local state
        setEvents(events.map(ev => 
          ev.id === editingEventId ? { ...ev, ...payload, updatedAt: new Date() } : ev
        ));
        setIsCreating(false);
        const stateReturnTo = (location.state as { returnTo?: string } | null)?.returnTo;
        const fallbackReturnTo =
          location.pathname.endsWith('/info') ||
          location.pathname.endsWith('/tables') ||
          location.pathname.endsWith('/rsvp-theme')
            ? `/auth/login/events/${editingEventId}`
            : undefined;
        const returnTo = stateReturnTo || fallbackReturnTo;
        navigate(returnTo || '/auth/login/events', { replace: true });
        showAlert('Berhasil', 'Acara berhasil diperbarui!', 'success');
      } else {
        payload.status = 'published';
        payload.subscriptionStatus = 'active';
        payload.partnerId = partnerId;
        payload.createdAt = serverTimestamp();
        let newDocId = '';
        
        const docRef = await addDoc(collection(db, 'events'), payload);
        newDocId = docRef.id;

        // Auto-unlock Wedding Planner project for Client Mandiri upon creating an event
        if (isSelfClient) {
          try {
            await setDoc(doc(db, 'wedding_planners', newDocId), {
              eventId: newDocId,
              plannerStatus: 'active',
              clientId: effectiveClientId,
              clientName: appUser.name || newEventCoupleName || newEventTitle,
              partnerId: null,
              totalBudget: 100000000,
              checklist: [],
              vendors: [],
              rundown: [],
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            }, { merge: true });
            window.dispatchEvent(new Event('guestly-planner-updated'));
          } catch (wpErr) {
            console.error('Failed to initialize wedding planner for self client:', wpErr);
          }
        }

        // Deduct quota if not superadmin/owner/admin and manual event is not enabled
        if (appUser?.role !== 'superadmin' && appUser?.role !== 'owner' && appUser?.role !== 'admin' && !appUser?.allowManualEvent && !appUser?.eventManual) {
           const currentCredit = appUser?.eventCredit !== undefined ? appUser.eventCredit : (appUser?.eventQuota || 0);
           const newQuota = Math.max(0, currentCredit - 1);
           try {
             await updateDoc(doc(db, 'users', appUser!.id), {
               eventCredit: newQuota,
               eventQuota: newQuota,
               updatedAt: serverTimestamp()
             });
           } catch(e) {
             console.error('Failed to deduct quota:', e);
           }
        }
        
        showAlert(
          'Berhasil',
          isSelfClient
            ? 'Acara berhasil dibuat dan fitur Wedding Planner telah otomatis terbuka!'
            : 'Acara berhasil dibuat!',
          'success'
        );
        navigate(`/auth/login/events/${newDocId}`);
      }
    } catch (error) {
      showAlert('Gagal', 'Failed to save event. Pastikan Anda memiliki pengaturan yang valid.', 'error');
      handleFirestoreError(error, editingEventId ? OperationType.UPDATE : OperationType.CREATE, editingEventId ? `events/${editingEventId}` : 'events');
    }
  };

  const handleAddCategory = () => {
    if (newCategory.trim() && !guestCategories.includes(newCategory.trim())) {
      setGuestCategories([...guestCategories, newCategory.trim()]);
      setNewCategory('');
    }
  };

  const handleRemoveCategory = (category: string) => {
    setGuestCategories(guestCategories.filter(c => c !== category));
  };

  const handleMoveCategory = (index: number, direction: 'up' | 'down') => {
    const newIndex = direction === 'up' ? index - 1 : index + 1;
    if (newIndex < 0 || newIndex >= guestCategories.length) return;
    const updated = [...guestCategories];
    const [moved] = updated.splice(index, 1);
    updated.splice(newIndex, 0, moved);
    setGuestCategories(updated);
  };

  const handleAddInvitationType = () => {
    if (newInvitationType.trim() && !invitationTypes.includes(newInvitationType.trim())) {
      setInvitationTypes([...invitationTypes, newInvitationType.trim()]);
      setNewInvitationType('');
    }
  };

  const handleRemoveInvitationType = (invType: string) => {
    setInvitationTypes(invitationTypes.filter(t => t !== invType));
  };

  const handleAddSession = () => {
    if (newSession.trim() && !sessions.includes(newSession.trim())) {
      setSessions([...sessions, newSession.trim()]);
      setNewSession('');
    }
  };

  const handleRemoveSession = (session: string) => {
    setSessions(sessions.filter(s => s !== session));
  };

  const handleAddSeatingTable = () => {
    const cleanName = newTableName.trim();
    if (!cleanName) {
      showAlert('Peringatan', 'Nama / Nomor Meja wajib diisi (contoh: Meja VVIP 1).', 'warning');
      return;
    }
    if (seatingTables.some((t) => t.name.toLowerCase() === cleanName.toLowerCase())) {
      showAlert('Peringatan', `Meja dengan nama "${cleanName}" sudah ada.`, 'warning');
      return;
    }
    const cap = Math.max(1, parseInt(newTableCapacity, 10) || 10);
    const created: SeatingTable = {
      id: `tbl-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      name: cleanName,
      zone: newTableZone,
      capacity: cap,
      shape: newTableShape,
      locationNote: newTableLocationNote.trim() || undefined,
    };
    setSeatingTables((prev) => [...prev, created]);
    setNewTableName('');
    setNewTableLocationNote('');
  };

  const handleGenerateVipPresetTables = () => {
    const presets: SeatingTable[] = [
      {
        id: `tbl-vvip-1`,
        name: 'Meja VVIP 1',
        zone: 'VVIP',
        capacity: 10,
        shape: 'round',
        locationNote: 'Depan Pelaminan Sisi Kanan',
      },
      {
        id: `tbl-vvip-2`,
        name: 'Meja VVIP 2',
        zone: 'VVIP',
        capacity: 10,
        shape: 'round',
        locationNote: 'Depan Pelaminan Sisi Kiri',
      },
      {
        id: `tbl-vip-1`,
        name: 'Meja VIP 1',
        zone: 'VIP',
        capacity: 10,
        shape: 'round',
        locationNote: 'Baris Kedua Tengah Kanan',
      },
      {
        id: `tbl-vip-2`,
        name: 'Meja VIP 2',
        zone: 'VIP',
        capacity: 10,
        shape: 'round',
        locationNote: 'Baris Kedua Tengah Kiri',
      },
      {
        id: `tbl-kel-1`,
        name: 'Meja Keluarga Inti',
        zone: 'Keluarga',
        capacity: 12,
        shape: 'long',
        locationNote: 'Samping Pelaminan',
      },
    ];
    const existingNames = new Set(seatingTables.map((t) => t.name.toLowerCase()));
    const toAdd = presets.filter((p) => !existingNames.has(p.name.toLowerCase()));
    if (toAdd.length === 0) {
      showAlert('Info', 'Preset meja VVIP & VIP sudah ada di daftar meja.', 'info');
      return;
    }
    setSeatingTables((prev) => [...prev, ...toAdd]);
    if (!guestCategories.some((c) => c.toUpperCase() === 'VVIP')) {
      setGuestCategories((prev) => ['VVIP', ...prev]);
    }
  };

  const handleRemoveSeatingTable = (id: string) => {
    setSeatingTables((prev) => prev.filter((t) => t.id !== id));
  };

  const handleAssignGuestToTable = async (guest: Guest, tableName: string) => {
    if (!editingEventId || !guest.id) return;
    const cleanTable = tableName.trim();
    if (cleanTable) {
      const targetTable = seatingTables.find((t) => t.name === cleanTable);
      if (targetTable) {
        const currentOccupied = modalEventGuests
          .filter((g) => g.id !== guest.id && (g.tableNumber || '') === cleanTable && g.rsvpStatus !== 'declined')
          .reduce((acc, g) => acc + Math.max(1, Number(g.pax) || 1), 0);
        const guestPax = Math.max(1, Number(guest.pax) || 1);
        if (currentOccupied + guestPax > targetTable.capacity) {
          showAlert(
            'Kapasitas Meja Penuh',
            `${targetTable.name} memiliki kapasitas ${targetTable.capacity} kursi (terisi ${currentOccupied} kursi). Tamu "${guest.name}" membutuhkan ${guestPax} kursi.`,
            'warning'
          );
          return;
        }
      }
    }
    setUpdatingGuestSeatId(guest.id);
    try {
      await updateDoc(doc(db, 'events', editingEventId, 'guests', guest.id), {
        tableNumber: cleanTable || '',
        updatedAt: serverTimestamp(),
      });
      setModalEventGuests((prev) =>
        prev.map((g) => (g.id === guest.id ? { ...g, tableNumber: cleanTable || undefined } : g))
      );
    } catch (err) {
      console.error('Failed to assign table:', err);
      showAlert('Gagal', 'Gagal menyimpan penempatan meja tamu.', 'error');
    } finally {
      setUpdatingGuestSeatId(null);
    }
  };

  const [eventToDelete, setEventToDelete] = useState<string | null>(null);

  const handleDeleteEvent = async () => {
    if (!eventToDelete) return;
    try {
      await deleteDoc(doc(db, 'events', eventToDelete));
      setEvents(events.filter(event => event.id !== eventToDelete));
      setEventToDelete(null);
      showAlert('Berhasil', 'Acara berhasil dihapus!', 'success');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `events/${eventToDelete}`);
      setEventToDelete(null);
      showAlert('Gagal', 'Gagal menghapus acara.', 'error');
    }
  };

  const promptDeleteEvent = (id: string, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const targetEv = events.find((ev) => ev.id === id);
    if (appUser?.role !== 'superadmin' && targetEv && isEventInactiveOrExpired(targetEv)) {
      showAlert(
        'Acara Terkunci',
        'Masa aktif acara telah berakhir / berstatus Draft. Fitur pengelolaan dikunci hingga dilakukan Top-Up Paket.',
        'warning'
      );
      return;
    }
    setEventToDelete(id);
  };

  const clientNameById = useMemo(() => {
    const map: Record<string, string> = {};
    clients.forEach((c) => {
      if (c.id) map[c.id] = c.name || '';
    });
    return map;
  }, [clients]);

  const getEventVendorInfo = (ev: EventRecord) => {
    if (ev.partnerId && vendorById[ev.partnerId]) {
      return vendorById[ev.partnerId];
    }
    if (ev.clientId) {
      const matchedClient = clients.find(c => c.id === ev.clientId);
      if (matchedClient?.partnerId && vendorById[matchedClient.partnerId]) {
        return vendorById[matchedClient.partnerId];
      }
    }
    return null;
  };

  const filteredEvents = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return events.filter((ev) => {
      const expired = isEventExpired(ev);
      const isDraft = ev.status === 'draft';
      if (statusFilter === 'active' && (expired || isDraft)) return false;
      if (statusFilter === 'draft' && !isDraft) return false;
      if (statusFilter === 'expired' && !expired) return false;

      if (!isWithinDateRange(ev.date, startDate, endDate)) return false;

      if (!q) return true;
      const clientName = ev.clientId ? (clientNameById[ev.clientId] || '') : '';
      const vendorName = getEventVendorInfo(ev)?.name || '';
      const haystack = [
        ev.title,
        ev.coupleName,
        ev.location,
        ev.eInviteVenueName,
        ev.status,
        clientName,
        vendorName,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [events, searchTerm, statusFilter, startDate, endDate, clientNameById, vendorById, clients]);

  const totalPages = Math.max(1, Math.ceil(filteredEvents.length / itemsPerPage));
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const startIndex = (safeCurrentPage - 1) * itemsPerPage;
  const endIndex = Math.min(startIndex + itemsPerPage, filteredEvents.length);
  const paginatedEvents = useMemo(
    () => filteredEvents.slice(startIndex, endIndex),
    [filteredEvents, startIndex, endIndex]
  );

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, statusFilter, startDate, endDate, itemsPerPage]);

  const hasActiveFilter =
    searchTerm.trim() !== '' ||
    statusFilter !== 'all' ||
    startDate !== '' ||
    endDate !== '';

  const hasActiveEventSubView = isCreating || isPartnerNoticeOpen || Boolean(eventToDelete);
  const standaloneSection = routeEventId
    ? location.pathname.endsWith('/info')
      ? 'info'
      : location.pathname.endsWith('/tables')
      ? 'tables'
      : location.pathname.endsWith('/rsvp-theme')
      ? 'theme'
      : null
    : null;
  const isEventRouteSubPage =
    location.pathname.endsWith('/events/add') ||
    location.pathname.endsWith('/edit') ||
    location.pathname.endsWith('/info') ||
    location.pathname.endsWith('/tables') ||
    location.pathname.endsWith('/rsvp-theme');
  const eventsSubPageLabel = isCreating
    ? isEventRouteSubPage
      ? ''
      : editingEventId
      ? 'Edit Acara'
      : 'Buat Acara Baru'
    : isPartnerNoticeOpen
    ? 'Verifikasi Partner Guestly'
    : eventToDelete
    ? 'Konfirmasi Hapus Acara'
    : '';

  useRegisterSubPageNav(
    hasActiveEventSubView,
    'events-list-subpage',
    eventsSubPageLabel,
    () => {
      if (isCreating) {
        closeEventModal(false);
      } else if (isPartnerNoticeOpen) {
        setIsPartnerNoticeOpen(false);
      } else if (eventToDelete) {
        setEventToDelete(null);
        showCancelAlert('Penghapusan acara telah dibatalkan.');
      }
    }
  );

  return (
    <div className="space-y-4">
      {!hasActiveEventSubView && (
        <>
          {appUser?.role === 'staff' && (
            <p className="text-sm text-gray-500">
              Anda masuk sebagai <span className="font-semibold text-indigo-600">{getRoleLabel(appUser.role, appUser.staffType)}</span>. Hanya menampilkan acara yang ditugaskan kepada Anda.
            </p>
          )}

          {/* Unified Filter Box: Row 1 Rentang Tgl Acara | Row 2 Search, Status & Limit */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-xs p-2.5 sm:p-3">
        <DateRangeFilterBar
          label="Rentang Tgl Acara"
          startDate={startDate}
          endDate={endDate}
          onStartDateChange={setStartDate}
          onEndDateChange={setEndDate}
          onClear={() => {
            setStartDate('');
            setEndDate('');
          }}
          position="top"
        />

        <div className="flex flex-col lg:flex-row lg:items-center gap-2">
          {/* Search */}
          <div className="relative flex-1 min-w-0">
            <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Cari nama acara, mempelai, vendor, atau lokasi..."
              className="w-full h-8.5 pl-8.5 pr-7 text-xs sm:text-sm bg-gray-50/70 border border-gray-200 rounded-lg text-gray-800 placeholder:text-gray-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 p-0.5 rounded transition-colors cursor-pointer"
                title="Hapus pencarian"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {/* Filter Status */}
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | 'active' | 'draft' | 'expired')}
              className="h-8.5 pl-2.5 pr-7 text-xs sm:text-sm bg-white border border-gray-200 rounded-lg text-gray-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition cursor-pointer flex-1 sm:flex-none min-w-[130px]"
              title="Filter status acara"
            >
              <option value="all">Semua Status</option>
              <option value="active">Aktif (Published)</option>
              <option value="draft">Draft</option>
              <option value="expired">Kedaluwarsa</option>
            </select>

            {/* Tampilkan 10, 25, 50 */}
            <div className="flex items-center gap-1.5 h-8.5 px-2.5 bg-white border border-gray-200 rounded-lg text-xs text-gray-600 focus-within:ring-2 focus-within:ring-indigo-500/20 focus-within:border-indigo-500 transition shrink-0">
              <span className="text-xs text-gray-500 whitespace-nowrap">Tampilkan</span>
              <select
                value={itemsPerPage}
                onChange={(e) => setItemsPerPage(Number(e.target.value))}
                className="bg-transparent text-xs sm:text-sm font-semibold text-gray-800 focus:outline-none cursor-pointer pr-0.5"
                title="Jumlah baris per halaman"
              >
                <option value={10}>10</option>
                <option value={25}>25</option>
                <option value={50}>50</option>
              </select>
            </div>
          </div>
        </div>
      </div>

      {/* Primary Action Bar (Between Filter Box & Table Box, Left Aligned) */}
      {canUserCreateEvent(appUser) && (
        <div className="flex items-center justify-start">
          <button
            onClick={openCreateModal}
            className="h-9 px-3.5 text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-1.5 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 shadow-xs transition-colors whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Create Event</span>
          </button>
        </div>
      )}

      {/* Warning banner if Owner / Partner / Admin business has not yet been registered with Name & Address by Super Admin */}
      {appUser && ['owner', 'partner', 'admin'].includes(appUser.role) && !loading && !isPartnerVerified && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-start gap-3">
          <div className="p-2 bg-amber-100 text-amber-700 rounded-lg shrink-0 mt-0.5">
            <Lock className="w-5 h-5" />
          </div>
          <div className="text-xs text-amber-900 space-y-1">
            <div className="font-bold text-sm">
              Data Partner Guestly Belum Terdaftar Lengkap (Create Event Terkunci)
            </div>
            <p>
              Untuk membuat acara sebagai <strong>Partner Guestly</strong>, identitas <strong>Nama Usaha beserta Alamat Lengkap Usaha</strong> Anda wajib didaftarkan terlebih dahulu oleh <strong>Super Admin Guestly</strong>. Silakan hubungi Super Admin untuk memverifikasi data bisnis Anda.
            </p>
          </div>
        </div>
      )}

        </>
      )}

      {isPartnerNoticeOpen && !isCreating && (
        <div className="bg-white rounded-xl border border-gray-200 shadow-xs p-5 sm:p-6 max-w-2xl mx-auto">
          <div className="space-y-4">
            <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-3">
              <div className="p-2 bg-amber-100 text-amber-700 rounded-lg shrink-0">
                <Building2 className="w-6 h-6" />
              </div>
              <div className="space-y-1.5 text-sm text-amber-950">
                <div className="font-bold">Data Usaha Partner Belum Didaftarkan oleh Super Admin</div>
                <p className="text-xs text-amber-900 leading-relaxed">
                  Sesuai kebijakan <strong>Partner Guestly</strong>, sebelum membuat acara baru (<em>Create Event</em>), data resmi usaha Anda meliputi <strong>Nama Usaha</strong> dan <strong>Alamat Lengkap Usaha</strong> wajib didaftarkan serta diverifikasi oleh <strong>Super Admin Guestly</strong>.
                </p>
              </div>
            </div>

            <div className="bg-gray-50 p-3.5 rounded-lg border border-gray-200 text-xs text-gray-700 space-y-1.5">
              <div className="font-semibold text-gray-900">Status Data Usaha Saat Ini:</div>
              <div className="flex justify-between">
                <span className="text-gray-500">Nama Usaha:</span>
                <span className="font-semibold text-gray-900">
                  {(ownerBusinessProfile?.businessName || appUser?.businessName || '').trim() || 'Belum Terdaftar'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Alamat Lengkap Usaha:</span>
                <span className="font-semibold text-red-600">
                  {(ownerBusinessProfile?.businessAddress || appUser?.businessAddress || '').trim() || 'Belum Didaftarkan oleh Super Admin'}
                </span>
              </div>
            </div>

            <div className="flex justify-end pt-3 border-t border-gray-100">
              <button
                type="button"
                onClick={() => setIsPartnerNoticeOpen(false)}
                className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 text-sm font-medium cursor-pointer"
              >
                Mengerti
              </button>
            </div>
          </div>
        </div>
      )}

      {isCreating && (
        <div className="bg-white rounded-xl border border-gray-200 shadow-xs p-5 sm:p-6">
        {!standaloneSection && (
        <div className="mb-6 border-b border-gray-200 overflow-x-auto">
          <nav className="-mb-px flex space-x-5" aria-label="Tabs">
            {!editingEventId && (
              <button
                type="button"
                onClick={() => {
                  setActiveTab('info');
                }}
                className={`${activeTab === 'info' ? 'border-indigo-500 text-indigo-600' : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'} whitespace-nowrap py-3 px-1 border-b-2 font-medium text-sm transition-colors cursor-pointer`}
              >
                Info Acara
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setActiveTab('categories');
                if (editingEventId && !location.pathname.endsWith('/edit')) {
                  navigate(`/auth/login/events/${editingEventId}/edit`, { replace: true });
                }
              }}
              className={`${activeTab === 'categories' ? 'border-indigo-500 text-indigo-600' : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'} whitespace-nowrap py-3 px-1 border-b-2 font-medium text-sm transition-colors cursor-pointer`}
            >
              Kategori &amp; Sesi
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('frame');
                if (editingEventId && !location.pathname.endsWith('/edit')) {
                  navigate(`/auth/login/events/${editingEventId}/edit`, { replace: true });
                }
              }}
              className={`${activeTab === 'frame' ? 'border-indigo-500 text-indigo-600' : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'} whitespace-nowrap py-3 px-1 border-b-2 font-semibold text-sm transition-colors flex items-center gap-1.5 cursor-pointer`}
            >
              <Monitor className="w-4 h-4 text-indigo-600" />
              <span>Layar Sapa</span>
            </button>
            {!editingEventId && (
              <button
                type="button"
                onClick={() => {
                  setActiveTab('theme');
                }}
                className={`${activeTab === 'theme' ? 'border-indigo-500 text-indigo-600' : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'} whitespace-nowrap py-3 px-1 border-b-2 font-medium text-sm transition-colors cursor-pointer`}
              >
                Tema RSVP
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setActiveTab('einvite');
                if (editingEventId && !location.pathname.endsWith('/edit')) {
                  navigate(`/auth/login/events/${editingEventId}/edit`, { replace: true });
                }
              }}
              className={`${activeTab === 'einvite' ? 'border-indigo-500 text-indigo-600' : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'} whitespace-nowrap py-3 px-1 border-b-2 font-semibold text-sm transition-colors flex items-center gap-1.5 cursor-pointer`}
            >
              <Sparkles className="w-4 h-4 text-indigo-600" />
              <span>E-Invitation</span>
            </button>
            {!editingEventId && (
              <button
                type="button"
                onClick={() => {
                  setActiveTab('tables');
                }}
                className={`${activeTab === 'tables' ? 'border-amber-500 text-amber-700' : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'} whitespace-nowrap py-3 px-1 border-b-2 font-semibold text-sm transition-colors flex items-center gap-1.5 cursor-pointer`}
              >
                <Crown className="w-4 h-4 text-amber-500" />
                <span>Manajemen Meja</span>
                <span className="px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider rounded-full bg-amber-100 text-amber-800 border border-amber-200">
                  Beta
                </span>
              </button>
            )}
          </nav>
        </div>
        )}

        <div className="space-y-6">
          {activeTab === 'info' && (
            <div className="space-y-4">
              <div className="bg-indigo-50/70 border border-indigo-100 rounded-xl px-4 py-3 flex items-start gap-2.5">
                <Sparkles className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                <p className="text-xs text-indigo-950 leading-relaxed">
                  <strong>Pusat Data Utama Acara:</strong> Seluruh data yang diisi di sini (<em>Nama Mempelai</em>, <em>Tanggal &amp; Jam</em>, <em>Nama Gedung</em>, <em>Alamat Venue</em>, <em>Link Google Maps</em>, serta <em>Foto Mempelai</em>) otomatis digunakan bersama oleh <strong>Layar Sapa</strong>, <strong>E-Invitation</strong>, <strong>WhatsApp</strong>, dan <strong>Halaman RSVP</strong> tanpa perlu input berulang.
                </p>
              </div>

              {appUser?.role !== 'client' && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Client *</label>
                  <select required value={newEventClientId} onChange={e => setNewEventClientId(e.target.value)} className="w-full border border-gray-300 rounded-md px-3 py-2 focus:ring-indigo-500 focus:border-indigo-500">
                    <option value="" disabled>Pilih Client</option>
                    {clients.map(client => (
                      <option key={client.id} value={client.id}>{client.name}</option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Nama Acara *</label>
                  <input required value={newEventTitle} onChange={e => setNewEventTitle(e.target.value)} type="text" className="w-full border border-gray-300 rounded-md px-3 py-2 focus:ring-indigo-500 focus:border-indigo-500" placeholder="Contoh: The Wedding Of Iklas Dan Yunis" />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-sm font-medium text-gray-700">Nama Mempelai (Pria &amp; Wanita)</label>
                    {(newEventCoupleName.trim() || newEventTitle.trim()) && (() => {
                      const parsed = splitCoupleNames(newEventCoupleName, '', '', newEventTitle);
                      return parsed.groom && parsed.bride ? (
                        <span className="text-[11px] font-semibold text-indigo-600">
                          {parsed.groom} &amp; {parsed.bride}
                        </span>
                      ) : null;
                    })()}
                  </div>
                  <input value={newEventCoupleName} onChange={e => setNewEventCoupleName(e.target.value)} type="text" className="w-full border border-gray-300 rounded-md px-3 py-2 focus:ring-indigo-500 focus:border-indigo-500" placeholder="Contoh: Iklas & Yunis (atau Iklas dan Yunis)" />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Tanggal Acara *</label>
                  <input required value={newEventDate} onChange={e => setNewEventDate(e.target.value)} type="date" className="w-full border border-gray-300 rounded-md px-3 py-2 focus:ring-indigo-500 focus:border-indigo-500" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Jam Acara</label>
                  <input value={newEventTime} onChange={e => setNewEventTime(e.target.value)} type="time" className="w-full border border-gray-300 rounded-md px-3 py-2 focus:ring-indigo-500 focus:border-indigo-500" />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Nama Gedung / Lokasi Acara</label>
                  <input value={newEventLocation} onChange={e => setNewEventLocation(e.target.value)} type="text" className="w-full border border-gray-300 rounded-md px-3 py-2 focus:ring-indigo-500 focus:border-indigo-500" placeholder="Contoh: Grand Ballroom / Gedung Graha Mulia" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Alamat Lengkap / Kota Venue</label>
                  <input value={eInviteVenueAddress} onChange={e => setEInviteVenueAddress(e.target.value)} type="text" className="w-full border border-gray-300 rounded-md px-3 py-2 focus:ring-indigo-500 focus:border-indigo-500" placeholder="Contoh: Jl. Melati No. 25, Semarang" />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1 flex items-center gap-1.5">
                    <MapPin className="w-4 h-4 text-rose-500" />
                    <span>Link Google Maps Lokasi Acara</span>
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="url"
                      value={eInviteMapsUrl}
                      onChange={(e) => setEInviteMapsUrl(e.target.value)}
                      className="flex-1 border border-gray-300 rounded-md px-3 py-2 focus:ring-indigo-500 focus:border-indigo-500"
                      placeholder="Contoh: https://maps.app.goo.gl/..."
                    />
                    {eInviteMapsUrl.trim() && (
                      <a
                        href={
                          /^https?:\/\//i.test(eInviteMapsUrl.trim())
                            ? eInviteMapsUrl.trim()
                            : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                                eInviteMapsUrl.trim()
                              )}`
                        }
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-md shrink-0 transition-colors"
                        title="Cek Link Maps"
                      >
                        <span>Cek Maps</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Link Undangan Digital (Opsional)</label>
                  <input value={newEventDigitalInviteLink} onChange={e => setNewEventDigitalInviteLink(e.target.value)} type="url" className="w-full border border-gray-300 rounded-md px-3 py-2 focus:ring-indigo-500 focus:border-indigo-500" placeholder="Contoh: https://undangan.com/iklas-yunis" />
                </div>
              </div>

              {/* Masa Aktif Otomatis 30 Hari */}
              <div className="rounded-lg border border-rose-100 bg-rose-50/50 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <Clock className="w-4 h-4 text-[#8C3A50] mt-0.5 shrink-0" />
                  <div>
                    <div className="text-xs font-bold text-slate-800">
                      Masa Aktif Acara (Otomatis 30 Hari dari Pembuatan)
                    </div>
                    <p className="text-[11px] text-slate-600 mt-0.5">
                      Setelah melewati tanggal masa aktif, status acara otomatis menjadi <strong>Draft</strong> dan fitur publik terkunci sampai dilakukan Top-Up paket.
                    </p>
                  </div>
                </div>
                {appUser?.role === 'superadmin' ? (
                  <div className="shrink-0">
                    <input
                      type="date"
                      value={newEventActiveUntil}
                      onChange={(e) => setNewEventActiveUntil(e.target.value)}
                      className="border border-rose-200 bg-white rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-800 focus:ring-[#8C3A50] focus:border-[#8C3A50]"
                    />
                  </div>
                ) : (
                  <span className="inline-flex items-center px-3 py-1.5 rounded-lg bg-white border border-rose-200 text-xs font-semibold text-[#8C3A50] shrink-0">
                    {newEventActiveUntil && parseFirestoreDate(newEventActiveUntil)
                      ? `Aktif s/d ${format(parseFirestoreDate(newEventActiveUntil)!, 'dd MMM yyyy')}`
                      : '30 Hari'}
                  </span>
                )}
              </div>

              <div className="border border-gray-200 rounded-lg p-4 bg-gray-50/60 space-y-3">
                <div className="flex items-center justify-between">
                  <label className="block text-sm font-medium text-gray-800 flex items-center gap-1.5">
                    <ImageIcon className="w-4 h-4 text-indigo-600" />
                    <span>Thumbnail WA / Foto Mempelai Utama (Opsional)</span>
                  </label>
                  {newEventThumbnail && (
                    <button
                      type="button"
                      onClick={() => setNewEventThumbnail('')}
                      className="text-xs font-medium text-rose-600 hover:text-rose-700"
                    >
                      Reset Default
                    </button>
                  )}
                </div>
                <p className="text-xs text-gray-500">
                  Cukup unggah <strong>1 foto mempelai</strong> di sini untuk otomatis digunakan pada <strong>Preview Link WhatsApp</strong>, <strong>Foto Kartu E-Invitation</strong>, dan <strong>Foto Mempelai Layar Sapa</strong> (dengan Auto Remove BG).
                </p>

                <MediaUploader
                  category="thumbnail"
                  maxSize={15 * 1024 * 1024}
                  allowedMimeTypes={['image/png', 'image/jpeg', 'image/webp']}
                  defaultValue={newEventThumbnail || undefined}
                  onUploadSuccess={(data) => setNewEventThumbnail(data.url)}
                  onUploadError={(err) => showAlert('Gagal Upload', err, 'error')}
                />

                <div>
                  <label className="block text-xs font-medium text-gray-500 mb-1">
                    Atau tempel URL gambar secara langsung:
                  </label>
                  <input
                    type="text"
                    value={newEventThumbnail}
                    onChange={e => setNewEventThumbnail(e.target.value)}
                    className="block w-full px-3 py-2 rounded-md border border-gray-300 bg-white focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
                    placeholder="https://contoh.com/foto-mempelai.jpg"
                  />
                </div>

                {newEventThumbnail ? (
                  <div className="flex items-center gap-3 pt-1">
                    <img
                      src={resolveMediaUrl(newEventThumbnail)}
                      alt="Preview Thumbnail"
                      className="w-14 h-14 rounded-lg object-cover border border-indigo-200 shadow-xs shrink-0 bg-white"
                      onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-emerald-700">✓ Thumbnail kustom aktif</p>
                      <p className="text-[11px] text-gray-500 truncate">{newEventThumbnail}</p>
                    </div>
                  </div>
                ) : (
                  <div className="text-xs text-gray-500 italic">
                    Belum diatur — menggunakan thumbnail default sistem.
                  </div>
                )}
              </div>
              <div className="flex items-start bg-indigo-50/50 p-4 rounded-lg border border-indigo-100">
                  <div className="flex items-center h-5">
                    <input
                      id="disable-rsvp-form"
                      type="checkbox"
                      checked={newEventDisableTicketRsvpForm}
                      onChange={(e) => setNewEventDisableTicketRsvpForm(e.target.checked)}
                      className="w-4 h-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                    />
                  </div>
                  <div className="ml-3 text-sm">
                    <label htmlFor="disable-rsvp-form" className="font-medium text-indigo-900 cursor-pointer">
                      Sembunyikan Form Kehadiran di Link Tiket Tamu
                    </label>
                    <p className="text-gray-500 mt-1">
                      Aktifkan ini jika Anda menggunakan platform (seperti Queinvite) untuk mengumpulkan konfirmasi kehadiran, dan ingin layar tiket Guestly hanya menampilkan QR Code saja.
                    </p>
                  </div>
              </div>
            </div>
          )}

          {activeTab === 'theme' && (
            <div className="space-y-4">
              <div className="bg-blue-50 border border-blue-100 p-4 rounded-lg text-sm text-blue-800">
                Tema ini akan mengubah tampilan Form RSVP Publik. Anda bisa mencobanya dengan melihat form rsvp publik setelah memilih tema.
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Pilih Tema Form RSVP</label>
                <select value={newEventTheme} onChange={e => setNewEventTheme(e.target.value)} className="w-full border border-gray-300 rounded-md px-3 py-2 focus:ring-indigo-500 focus:border-indigo-500 bg-white">
                  <option value="default">Default</option>
                  <option value="facebook">Facebook</option>
                  <option value="gold">Gold</option>
                  <option value="tiktok">Tiktok</option>
                </select>
              </div>
            </div>
          )}

          {activeTab === 'einvite' && (
            <div className="space-y-5">
              {/* Template Selection Section */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-bold text-slate-900">
                      1. Pilih Template Kartu E-Invitation
                    </h4>
                    <p className="text-xs text-slate-500">
                      Pilih desain template undangan digital dari katalog sistem atau sesuaikan dengan tema acara Anda.
                    </p>
                  </div>
                  {appUser?.role === 'superadmin' && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setIsQuickUploadingTemplate(!isQuickUploadingTemplate)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Upload Template Baru</span>
                      </button>
                      <Link
                        to="/auth/login/admin/e-invitation-templates"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-lg transition-colors"
                      >
                        <span>Kelola Katalog</span>
                      </Link>
                    </div>
                  )}
                </div>

                {/* Quick Upload Form for Super Admin */}
                {appUser?.role === 'superadmin' && isQuickUploadingTemplate && (
                  <div className="p-3.5 bg-white border border-indigo-200 rounded-xl space-y-3">
                    <div className="text-xs font-bold text-indigo-900">
                      Upload Cepat Template E-Invitation Baru
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-gray-700 mb-1">
                        Nama Template *
                      </label>
                      <input
                        type="text"
                        value={quickTemplateName}
                        onChange={(e) => setQuickTemplateName(e.target.value)}
                        className="w-full border border-gray-300 rounded-lg px-3 py-1.5 text-xs"
                        placeholder="Contoh: Card 1 - Blush Floral Arch"
                      />
                    </div>
                    <MediaUploader
                      category="E-Invitation"
                      maxSize={15 * 1024 * 1024}
                      allowedMimeTypes={['image/png', 'image/jpeg', 'image/webp']}
                      defaultValue={quickTemplateUrl || undefined}
                      onUploadSuccess={(data) => {
                        setQuickTemplateUrl(data.url);
                        setQuickTemplateKey(data.key);
                      }}
                      onUploadError={(err) => showAlert('Gagal Upload', err, 'error')}
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setIsQuickUploadingTemplate(false)}
                        className="px-3 py-1.5 text-xs font-medium text-gray-600 bg-gray-100 rounded-lg hover:bg-gray-200"
                      >
                        Batal
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          if (!quickTemplateName.trim() || !quickTemplateUrl.trim()) {
                            showAlert('Peringatan', 'Nama dan file gambar template wajib diisi.', 'warning');
                            return;
                          }
                          const newTpl: EInviteTemplate = {
                            id: `tpl-${Date.now().toString(36)}`,
                            name: quickTemplateName.trim(),
                            imageUrl: quickTemplateUrl.trim(),
                            r2Key: quickTemplateKey || undefined,
                            primaryColor: '#153B31',
                            accentColor: '#C98583',
                            guestBoxBg: '#F3E4E2',
                            footerColor: '#C27D7A',
                            isDefault: false,
                            createdAt: new Date().toISOString(),
                          };
                          const updated = [...eInviteTemplates, newTpl];
                          await eInviteTemplateService.saveTemplates(updated);
                          setEInviteTemplates(updated);
                          setSelectedEInviteTemplateId(newTpl.id);
                          setSelectedEInviteTemplateUrl(newTpl.imageUrl);
                          setQuickTemplateName('');
                          setQuickTemplateUrl('');
                          setQuickTemplateKey('');
                          setIsQuickUploadingTemplate(false);
                          showAlert('Berhasil', 'Template baru berhasil ditambahkan ke katalog!', 'success');
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Simpan & Gunakan Template</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Template Selector Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {eInviteTemplates.map((tpl) => {
                    const isSelected = selectedEInviteTemplateId === tpl.id;
                    return (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => {
                          setSelectedEInviteTemplateId(tpl.id);
                          setSelectedEInviteTemplateUrl(tpl.imageUrl || '');
                        }}
                        className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                          isSelected
                            ? 'bg-white border-indigo-600 ring-2 ring-indigo-500/20 shadow-xs'
                            : 'bg-white/70 border-slate-200 hover:bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="text-xs font-bold text-slate-800 truncate">
                            {tpl.name}
                          </span>
                          {isSelected && (
                            <span className="w-4 h-4 rounded-full bg-indigo-600 text-white flex items-center justify-center shrink-0">
                              <Check className="w-2.5 h-2.5" />
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 mt-2">
                          <span
                            className="w-3 h-3 rounded-full border border-gray-300"
                            style={{ backgroundColor: tpl.primaryColor || '#153B31' }}
                          />
                          <span
                            className="w-3 h-3 rounded-full border border-gray-300"
                            style={{ backgroundColor: tpl.accentColor || '#C98583' }}
                          />
                          <span
                            className="w-3 h-3 rounded-full border border-gray-300"
                            style={{ backgroundColor: tpl.footerColor || '#C27D7A' }}
                          />
                          <span className="text-[10px] text-slate-400 ml-auto">
                            {tpl.imageUrl ? 'Katalog Kustom' : 'Bawaan'}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Dynamic Variables Form */}
              <div className="space-y-4 border border-slate-200 rounded-xl p-4 sm:p-5 bg-white shadow-2xs">
                <div className="border-b border-slate-100 pb-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-bold text-slate-900">
                      2. Pengaturan Teks &amp; Mode Kartu E-Invitation
                    </h4>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Data mempelai, tanggal, jam, lokasi gedung, alamat, link Google Maps, dan foto diambil otomatis dari <strong>Tab Info Acara</strong>.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('info')}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-lg transition-colors cursor-pointer shrink-0"
                  >
                    <Edit className="w-3.5 h-3.5" />
                    <span>Ubah Data di Info Acara</span>
                  </button>
                </div>

                {/* Row 1: Judul Atas Kartu & Mode Tampilan */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-xs font-semibold text-slate-700">
                        Judul Atas Kartu
                      </label>
                      <span className="text-[10px] font-mono text-slate-400">Header</span>
                    </div>
                    <input
                      type="text"
                      value={eInviteHeaderText}
                      onChange={(e) => setEInviteHeaderText(e.target.value)}
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-indigo-500 focus:border-indigo-500"
                      placeholder="THE WEDDING OF"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-xs font-semibold text-slate-700">
                        Mode Tampilan Halaman Link Tamu
                      </label>
                      <span className="text-[10px] font-mono text-slate-400">Layout</span>
                    </div>
                    <select
                      value={eInviteMode}
                      onChange={(e) => setEInviteMode(e.target.value as 'full' | 'compact')}
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white focus:ring-indigo-500 focus:border-indigo-500"
                    >
                      <option value="full">Lengkap (Kartu E-Invitation + Form RSVP)</option>
                      <option value="compact">Ringkas (Fokus Kartu E-Invitation &amp; QR Saja)</option>
                    </select>
                  </div>
                </div>

                {/* Row 2: Kalimat Undangan & Teks Penutup Footer */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-xs font-semibold text-slate-700">
                        Kalimat Undangan di Bawah Nama Tamu
                      </label>
                      <span className="text-[10px] font-mono text-slate-400">Greeting</span>
                    </div>
                    <input
                      type="text"
                      value={eInviteGreetingText}
                      onChange={(e) => setEInviteGreetingText(e.target.value)}
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-indigo-500 focus:border-indigo-500"
                      placeholder="Dengan hormat, kami mengundang Bapak/Ibu/Saudara/i..."
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-xs font-semibold text-slate-700">
                        Teks Penutup Footer Kartu
                      </label>
                      <span className="text-[10px] font-mono text-slate-400">Footer</span>
                    </div>
                    <input
                      type="text"
                      value={eInviteFooterText}
                      onChange={(e) => setEInviteFooterText(e.target.value)}
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-indigo-500 focus:border-indigo-500"
                      placeholder="ATAS KEHADIRAN DAN DOA RESTUNYA"
                    />
                  </div>
                </div>
              </div>

              {/* Live Preview inside Tab */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
                    3. Pratinjau Langsung Kartu E-Invitation (16:9)
                  </span>
                  <span className="text-[11px] text-slate-400">
                    Tersinkronisasi otomatis dengan Tab Info Acara
                  </span>
                </div>
                <EInvitationCard
                  template={
                    eInviteTemplates.find((t) => t.id === selectedEInviteTemplateId) ||
                    DEFAULT_EINVITE_TEMPLATES[0]
                  }
                  event={{
                    title: newEventTitle || 'The Wedding Of Rizky & Aulia',
                    coupleName: newEventCoupleName || 'Rizky & Aulia',
                    date: newEventDate || '2026-12-15',
                    time: newEventTime || '09.00 - 14.00 WIB',
                    location: newEventLocation || 'Gedung Serbaguna Graha Anugerah',
                    thumbnailUrl: newEventThumbnail || undefined,
                    eInviteTemplateId: selectedEInviteTemplateId,
                    eInviteTemplateUrl: selectedEInviteTemplateUrl,
                    eInviteHeaderText,
                    eInviteVenueName: newEventLocation || undefined,
                    eInviteVenueAddress: eInviteVenueAddress || undefined,
                    eInviteMapsUrl,
                    eInviteGreetingText,
                    eInviteFooterText,
                  }}
                  guest={{
                    name: 'Bpk. Adi Putro & Keluarga',
                    ticketCode: 'GUEST123456',
                    category: 'VIP',
                  }}
                />
              </div>
            </div>
          )}

          {activeTab === 'frame' && (
            <div className="space-y-5">
              {/* 1. Template & Background Selection */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-bold text-slate-900">
                      1. Pilih Template / Background Layar Sapa
                    </h4>
                    <p className="text-xs text-slate-500">
                      Pilih desain template dari katalog Layar Sapa. Memiliki background kosongan bawaan yang otomatis menyesuaikan jika background diisi.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {editingEventId && (
                      <a
                        href={`/events/${editingEventId}/greeting`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors"
                      >
                        <Monitor className="w-3.5 h-3.5" />
                        <span>Buka Layar Sapa</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                    {appUser?.role === 'superadmin' && (
                      <>
                        <button
                          type="button"
                          onClick={() => setIsQuickUploadingGreetingTemplate(!isQuickUploadingGreetingTemplate)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Upload Template Baru</span>
                        </button>
                        <Link
                          to="/auth/login/admin/greeting-templates"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-lg transition-colors"
                        >
                          <span>Kelola Katalog</span>
                        </Link>
                      </>
                    )}
                  </div>
                </div>

                {/* Quick Upload Form for Super Admin */}
                {appUser?.role === 'superadmin' && isQuickUploadingGreetingTemplate && (
                  <div className="p-3.5 bg-white border border-indigo-200 rounded-xl space-y-3">
                    <div className="text-xs font-bold text-indigo-900">
                      Upload Cepat Template Layar Sapa Baru
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-gray-700 mb-1">
                        Nama Template Layar Sapa *
                      </label>
                      <input
                        type="text"
                        value={quickGreetingTemplateName}
                        onChange={(e) => setQuickGreetingTemplateName(e.target.value)}
                        className="w-full border border-gray-300 rounded-lg px-3 py-1.5 text-xs"
                        placeholder="Contoh: Layar Sapa - Blush Stage Arch"
                      />
                    </div>
                    <MediaUploader
                      category="Layar Sapa"
                      maxSize={15 * 1024 * 1024}
                      allowedMimeTypes={['image/png', 'image/jpeg', 'image/webp']}
                      defaultValue={quickGreetingTemplateUrl || undefined}
                      onUploadSuccess={(data) => {
                        setQuickGreetingTemplateUrl(data.url);
                        setQuickGreetingTemplateKey(data.key);
                      }}
                      onUploadError={(err) => showAlert('Gagal Upload', err, 'error')}
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setIsQuickUploadingGreetingTemplate(false)}
                        className="px-3 py-1.5 text-xs font-medium text-gray-600 bg-gray-100 rounded-lg hover:bg-gray-200"
                      >
                        Batal
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          if (!quickGreetingTemplateName.trim() || !quickGreetingTemplateUrl.trim()) {
                            showAlert('Peringatan', 'Nama dan file gambar template Layar Sapa wajib diisi.', 'warning');
                            return;
                          }
                          const newTpl: GreetingScreenTemplate = {
                            id: `greet-${Date.now().toString(36)}`,
                            name: quickGreetingTemplateName.trim(),
                            imageUrl: quickGreetingTemplateUrl.trim(),
                            r2Key: quickGreetingTemplateKey || undefined,
                            primaryColor: '#153B31',
                            accentColor: '#C98583',
                            guestBoxBg: '#F4E3E1',
                            footerColor: '#C27D7A',
                            showFooterStrip: true,
                            isDefault: false,
                            createdAt: new Date().toISOString(),
                          };
                          const updated = [...greetingTemplates, newTpl];
                          await greetingTemplateService.saveTemplates(updated);
                          setGreetingTemplates(updated);
                          setSelectedGreetingTemplateId(newTpl.id);
                          setSelectedGreetingTemplateUrl(newTpl.imageUrl);
                          setQuickGreetingTemplateName('');
                          setQuickGreetingTemplateUrl('');
                          setQuickGreetingTemplateKey('');
                          setIsQuickUploadingGreetingTemplate(false);
                          showAlert('Berhasil', 'Template Layar Sapa baru berhasil ditambahkan ke katalog!', 'success');
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Simpan &amp; Gunakan Template</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Template Selector Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {greetingTemplates.map((tpl) => {
                    const isSelected = selectedGreetingTemplateId === tpl.id;
                    return (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => {
                          setSelectedGreetingTemplateId(tpl.id);
                          setSelectedGreetingTemplateUrl(tpl.imageUrl || '');
                        }}
                        className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                          isSelected
                            ? 'bg-white border-indigo-600 ring-2 ring-indigo-500/20 shadow-xs'
                            : 'bg-white/70 border-slate-200 hover:bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="text-xs font-bold text-slate-800 truncate">
                            {tpl.name}
                          </span>
                          {isSelected && (
                            <span className="w-4 h-4 rounded-full bg-indigo-600 text-white flex items-center justify-center shrink-0">
                              <Check className="w-2.5 h-2.5" />
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 mt-2">
                          <span
                            className="w-3 h-3 rounded-full border border-gray-300"
                            style={{ backgroundColor: tpl.primaryColor || '#153B31' }}
                          />
                          <span
                            className="w-3 h-3 rounded-full border border-gray-300"
                            style={{ backgroundColor: tpl.accentColor || '#C98583' }}
                          />
                          <span
                            className="w-3 h-3 rounded-full border border-gray-300"
                            style={{ backgroundColor: tpl.footerColor || '#C27D7A' }}
                          />
                          <span className="text-[10px] text-slate-400 ml-auto">
                            {tpl.imageUrl ? 'Katalog Kustom' : 'Background Kosongan'}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Custom Background & Couple Photo Upload / Override per Event */}
                {/* Photo Frame Style Selector (4 Options for Client / Vendor) */}
                <div className="pt-3 border-t border-slate-200/80 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="text-xs font-bold text-slate-800">
                        Gaya Tampilan Foto Mempelai di Layar Sapa
                      </span>
                      <p className="text-[11px] text-slate-500">
                        Pilih konsep bingkai foto di sisi kiri Layar Sapa (Opsi 1–3 tampil tajam &amp; utuh <strong>tanpa perlu Remove BG</strong>).
                      </p>
                    </div>
                    <span className="text-[11px] font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 rounded-full">
                      Live Preview Otomatis
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                    {(
                      [
                        {
                          id: 'curved_split' as GreetingPhotoStyle,
                          title: '1. Lengkung Penuh (E-Invite)',
                          badge: 'Rekomendasi · Tanpa Remove BG',
                          desc: 'Foto utuh di sisi kiri dengan potongan kurva lengkung & garis aksen serasi E-Invitation.',
                        },
                        {
                          id: 'arch_frame' as GreetingPhotoStyle,
                          title: '2. Bingkai Kubah Royal Arch',
                          badge: 'Tanpa Remove BG',
                          desc: 'Foto utuh di dalam bingkai jendela kubah mewah dengan list emas di atas latar bunga.',
                        },
                        {
                          id: 'soft_vignette' as GreetingPhotoStyle,
                          title: '3. Gradasi Halus (Soft Blend)',
                          badge: 'Tanpa Remove BG',
                          desc: 'Tepi foto memudar lembut menyatu ke latar panggung tanpa garis bingkai tegas.',
                        },
                        {
                          id: 'cutout' as GreetingPhotoStyle,
                          title: '4. Potong Latar (Remove BG)',
                          badge: 'Auto Cutout / PNG',
                          desc: 'Otomatis menghapus latar foto (cocok untuk foto studio latar polos atau file PNG).',
                        },
                      ] as const
                    ).map((opt) => {
                      const active = greetingPhotoStyle === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            setGreetingPhotoStyle(opt.id);
                            setGreetingAutoRemoveBg(opt.id === 'cutout');
                          }}
                          className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                            active
                              ? 'bg-white border-indigo-600 ring-2 ring-indigo-500/20 shadow-xs'
                              : 'bg-white/75 border-slate-200 hover:bg-white'
                          }`}
                        >
                          <div>
                            <div className="flex items-start justify-between gap-1.5">
                              <span className="text-xs font-bold text-slate-900 leading-snug">
                                {opt.title}
                              </span>
                              {active && (
                                <span className="w-4 h-4 rounded-full bg-indigo-600 text-white flex items-center justify-center shrink-0 mt-0.5">
                                  <Check className="w-2.5 h-2.5" />
                                </span>
                              )}
                            </div>
                            <span
                              className={`inline-block mt-1 px-2 py-0.5 rounded text-[10px] font-semibold ${
                                opt.id === 'cutout'
                                  ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                  : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                              }`}
                            >
                              {opt.badge}
                            </span>
                            <p className="text-[11px] text-slate-500 mt-1.5 leading-relaxed">
                              {opt.desc}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-200/80 grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="text-xs font-bold text-slate-800">
                          Foto Mempelai Sisi Kiri (Opsional)
                        </span>
                        <p className="text-[11px] text-slate-500">
                          Jika dikosongkan, otomatis menggunakan <strong>Fallback Thumbnail Acara</strong> sesuai gaya bingkai yang dipilih di atas.
                        </p>
                      </div>
                      {greetingCouplePhotoUrl && (
                        <button
                          type="button"
                          onClick={() => setGreetingCouplePhotoUrl('')}
                          className="text-[11px] font-semibold text-rose-600 hover:text-rose-700 cursor-pointer shrink-0"
                        >
                          Reset ke Fallback Thumbnail
                        </button>
                      )}
                    </div>

                    <MediaUploader
                      category="Layar Sapa"
                      maxSize={10 * 1024 * 1024}
                      allowedMimeTypes={['image/png', 'image/jpeg', 'image/webp']}
                      defaultValue={greetingCouplePhotoUrl || undefined}
                      onUploadSuccess={(data) => setGreetingCouplePhotoUrl(data.url)}
                      onUploadError={(err) => showAlert('Gagal Upload', err, 'error')}
                    />

                    <div className="pt-1.5 space-y-1.5">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={greetingUseThumbnailFallback}
                          onChange={(e) => setGreetingUseThumbnailFallback(e.target.checked)}
                          className="rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                        />
                        <span className="text-[11px] font-semibold text-slate-700">
                          Gunakan Fallback Thumbnail Acara jika Foto Mempelai tidak ditambahkan
                        </span>
                      </label>
                      {!greetingCouplePhotoUrl && greetingUseThumbnailFallback && newEventThumbnail && (
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-50 border border-emerald-200 text-[11px] font-medium text-emerald-800">
                          <Sparkles className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          <span>
                            Aktif menggunakan Thumbnail Acara ({greetingPhotoStyle === 'curved_split' ? 'Gaya Lengkung E-Invite' : greetingPhotoStyle === 'arch_frame' ? 'Bingkai Kubah Royal Arch' : greetingPhotoStyle === 'soft_vignette' ? 'Gradasi Halus' : 'Auto Remove BG'})
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="text-xs font-bold text-slate-800">
                          Background Penuh 16:9 Khusus Acara (Opsional)
                        </span>
                        <p className="text-[11px] text-slate-500">
                          Unggah gambar latar khusus acara (16:9). Kosongkan untuk memakai background + foto mempelai dari template di atas.
                        </p>
                      </div>
                      {newEventFrame && (
                        <button
                          type="button"
                          onClick={() => {
                            setNewEventFrame('');
                            setSelectedGreetingTemplateUrl('');
                          }}
                          className="text-[11px] font-semibold text-rose-600 hover:text-rose-700 cursor-pointer shrink-0"
                        >
                          Reset Background
                        </button>
                      )}
                    </div>

                    <MediaUploader
                      category="Layar Sapa"
                      maxSize={15 * 1024 * 1024}
                      allowedMimeTypes={['image/png', 'image/jpeg', 'image/webp']}
                      defaultValue={newEventFrame || undefined}
                      onUploadSuccess={(data) => {
                        setNewEventFrame(data.url);
                        setSelectedGreetingTemplateUrl(data.url);
                      }}
                      onUploadError={(err) => showAlert('Gagal Upload', err, 'error')}
                    />
                  </div>
                </div>
              </div>

              {/* 2. Pengaturan Teks Sapaan & Tampilan Layar Sapa */}
              <div className="space-y-4 border border-slate-200 rounded-xl p-4 sm:p-5 bg-white shadow-2xs">
                <div className="border-b border-slate-100 pb-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-bold text-slate-900">
                      2. Pengaturan Teks Sapaan &amp; Pita Bawah Layar Sapa
                    </h4>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Nama mempelai, tanggal, jam acara, nama gedung, alamat/kota, dan foto mempelai diambil otomatis dari <strong>Tab Info Acara</strong>.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('info')}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-lg transition-colors cursor-pointer shrink-0"
                  >
                    <Edit className="w-3.5 h-3.5" />
                    <span>Ubah Data di Info Acara</span>
                  </button>
                </div>

                {/* Row 1: Salutation & Event Subheader */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-xs font-semibold text-slate-700">
                        Sapaan di Atas Kotak Nama Tamu
                      </label>
                      <span className="text-[10px] font-mono text-slate-400">Salutation</span>
                    </div>
                    <input
                      type="text"
                      value={greetingWelcomeSubtext}
                      onChange={(e) => setGreetingWelcomeSubtext(e.target.value)}
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-indigo-500 focus:border-indigo-500"
                      placeholder="BAPAK/IBU"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-xs font-semibold text-slate-700">
                        Teks di Atas Nama Mempelai
                      </label>
                      <span className="text-[10px] font-mono text-slate-400">Sub-Header</span>
                    </div>
                    <input
                      type="text"
                      value={greetingHeaderText}
                      onChange={(e) => setGreetingHeaderText(e.target.value)}
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-indigo-500 focus:border-indigo-500"
                      placeholder="DI ACARA PERNIKAHAN"
                    />
                  </div>
                </div>

                {/* Row 2: Teks Pita Bawah & Toggle Opsi */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-center">
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-xs font-semibold text-slate-700">
                        Teks Ucapan Pita Bawah
                      </label>
                      <span className="text-[10px] font-mono text-slate-400">Footer</span>
                    </div>
                    <input
                      type="text"
                      value={greetingFooterText}
                      onChange={(e) => setGreetingFooterText(e.target.value)}
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-indigo-500 focus:border-indigo-500"
                      placeholder="Terima kasih atas kehadiran dan doa restunya."
                    />
                  </div>

                  <div className="space-y-2 pt-1 sm:pt-5">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={greetingShowFooterStrip}
                        onChange={(e) => setGreetingShowFooterStrip(e.target.checked)}
                        className="rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                      />
                      <span className="text-xs font-semibold text-slate-700">
                        Tampilkan Ucapan Terima Kasih di Pita Bawah
                      </span>
                    </label>
                    <label className="flex items-center gap-2 cursor-not-allowed">
                      <input
                        type="checkbox"
                        checked={true}
                        disabled
                        readOnly
                        className="rounded border-gray-300 text-indigo-600 focus:ring-indigo-500 cursor-not-allowed"
                      />
                      <span className="text-xs font-semibold text-slate-700">
                        Tampilkan Badge Logo Guestly di Bagian Atas
                      </span>
                      <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                        Wajib
                      </span>
                    </label>
                  </div>
                </div>
              </div>

              {/* 3. Live Preview Layar Sapa (16:9) */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
                    3. Pratinjau Langsung Layar Sapa (16:9)
                  </span>
                  <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 shadow-2xs">
                    <button
                      type="button"
                      onClick={() => setGreetingPreviewMode('welcome')}
                      className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                        greetingPreviewMode === 'welcome'
                          ? 'bg-indigo-600 text-white'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Saat Tamu Check-In
                    </button>
                    <button
                      type="button"
                      onClick={() => setGreetingPreviewMode('standby')}
                      className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                        greetingPreviewMode === 'standby'
                          ? 'bg-indigo-600 text-white'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Mode Standby
                    </button>
                  </div>
                </div>

                <GreetingScreenCanvas
                  template={
                    greetingTemplates.find((t) => t.id === selectedGreetingTemplateId) ||
                    DEFAULT_GREETING_TEMPLATES[0]
                  }
                  mode={greetingPreviewMode}
                  event={{
                    title: newEventTitle || 'The Wedding Of Fredi & Lony',
                    coupleName: newEventCoupleName || 'Fredi & Lony',
                    date: newEventDate || '2026-10-11',
                    time: newEventTime || undefined,
                    location: newEventLocation || 'Gedung Graha Mulia',
                    thumbnailUrl: newEventThumbnail || undefined,
                    frameOverlayUrl: newEventFrame || undefined,
                    greetingTemplateId: selectedGreetingTemplateId,
                    greetingTemplateUrl: selectedGreetingTemplateUrl || newEventFrame || undefined,
                    greetingCouplePhotoUrl: greetingCouplePhotoUrl || undefined,
                    greetingPhotoStyle,
                    greetingUseThumbnailFallback,
                    greetingAutoRemoveBg: greetingPhotoStyle === 'cutout',
                    greetingHeaderText,
                    greetingWelcomeSubtext,
                    greetingTimeText: newEventTime
                      ? `${newEventTime.replace(':', '.')} WIB`
                      : '10.00 WIB',
                    greetingVenueTitle: newEventLocation || 'Gedung Graha Mulia',
                    greetingVenueSubtitle: eInviteVenueAddress || 'Semarang, Jawa Tengah',
                    eInviteVenueAddress: eInviteVenueAddress || undefined,
                    greetingFooterText,
                    greetingShowLogo: true,
                    greetingShowFooterStrip,
                  }}
                  guest={{
                    name: greetingPreviewGuestName || 'Iklas Padli',
                    ticketCode: 'GUEST123456',
                  }}
                />
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <label className="text-[11px] font-semibold text-slate-600">
                    Uji Panjang Nama Tamu (Otomatis Menyesuaikan Kotak):
                  </label>
                  <div className="flex items-center gap-1.5 flex-1 max-w-sm">
                    <input
                      type="text"
                      value={greetingPreviewGuestName}
                      onChange={(e) => setGreetingPreviewGuestName(e.target.value)}
                      className="w-full border border-slate-300 rounded-lg px-2.5 py-1 text-xs bg-white"
                      placeholder="Ketik nama tamu untuk tes batas kotak..."
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'categories' && (
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Tambah Kategori Tamu</label>
                <div className="flex gap-2">
                  <input 
                    value={newCategory} 
                    onChange={e => setNewCategory(e.target.value)} 
                    onKeyDown={e => e.key === 'Enter' && (e.preventDefault(), handleAddCategory())}
                    type="text" 
                    className="flex-1 border border-gray-300 rounded-md px-3 py-2 focus:ring-indigo-500 focus:border-indigo-500" 
                    placeholder="Contoh: VIP, Keluarga, Teman Kantor..." 
                  />
                  <button onClick={handleAddCategory} type="button" className="px-4 py-2 bg-gray-100 text-gray-700 rounded-md hover:bg-gray-200 font-medium">
                    Tambah
                  </button>
                </div>
              </div>

              <div className="mt-4">
                <h4 className="text-sm font-medium text-gray-700 mb-2">Daftar Kategori (Urutan Prioritas Sort):</h4>
                {guestCategories.length === 0 ? (
                  <p className="text-sm text-gray-500 italic">Belum ada kategori ditambahkan.</p>
                ) : (
                  <ul className="space-y-2">
                    {guestCategories.map((category, idx) => (
                      <li key={category} className="flex justify-between items-center bg-gray-50 px-3 py-2 rounded-md border border-gray-100">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-mono text-gray-400 w-5">{idx + 1}.</span>
                          <span className="text-sm font-medium text-gray-800">{category}</span>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleMoveCategory(idx, 'up')}
                            disabled={idx === 0}
                            className="p-1 text-gray-500 hover:text-indigo-600 hover:bg-indigo-50 rounded disabled:opacity-30"
                            title="Naikkan Urutan"
                          >
                            <ArrowUp className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMoveCategory(idx, 'down')}
                            disabled={idx === guestCategories.length - 1}
                            className="p-1 text-gray-500 hover:text-indigo-600 hover:bg-indigo-50 rounded disabled:opacity-30"
                            title="Turunkan Urutan"
                          >
                            <ArrowDown className="w-4 h-4" />
                          </button>
                          <button type="button" onClick={() => handleRemoveCategory(category)} className="p-1 text-red-500 hover:text-red-700 hover:bg-red-50 rounded">
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="pt-6 border-t border-gray-100 mt-6">
                <label className="block text-sm font-medium text-gray-700 mb-1">Tambah Tipe Undangan</label>
                <div className="flex gap-2">
                  <input 
                    value={newInvitationType} 
                    onChange={e => setNewInvitationType(e.target.value)} 
                    onKeyDown={e => e.key === 'Enter' && (e.preventDefault(), handleAddInvitationType())}
                    type="text" 
                    className="flex-1 border border-gray-300 rounded-md px-3 py-2 focus:ring-indigo-500 focus:border-indigo-500" 
                    placeholder="Contoh: Mempelai Pria, Mempelai Wanita, Undangan Fisik, Undangan Digital..." 
                  />
                  <button onClick={handleAddInvitationType} type="button" className="px-4 py-2 bg-gray-100 text-gray-700 rounded-md hover:bg-gray-200 font-medium">
                    Tambah
                  </button>
                </div>
                {['Mempelai Pria', 'Mempelai Wanita', 'Keluarga Bersama', 'Undangan Digital', 'Undangan Fisik'].some(
                  (preset) => !invitationTypes.includes(preset)
                ) && (
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] text-gray-500">Saran cepat:</span>
                    {['Mempelai Pria', 'Mempelai Wanita', 'Keluarga Bersama', 'Undangan Digital', 'Undangan Fisik']
                      .filter((preset) => !invitationTypes.includes(preset))
                      .map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setInvitationTypes([...invitationTypes, preset])}
                          className="px-2 py-0.5 text-[11px] font-medium rounded-md border border-gray-200 bg-white text-gray-700 hover:border-indigo-300 hover:text-indigo-700 hover:bg-indigo-50/50 transition-colors cursor-pointer"
                        >
                          + {preset}
                        </button>
                      ))}
                  </div>
                )}
              </div>

              <div className="mt-4">
                <h4 className="text-sm font-medium text-gray-700 mb-2">Daftar Tipe Undangan:</h4>
                {invitationTypes.length === 0 ? (
                  <p className="text-sm text-gray-500 italic">Belum ada tipe undangan ditambahkan.</p>
                ) : (
                  <ul className="space-y-2">
                    {invitationTypes.map(invType => (
                      <li key={invType} className="flex justify-between items-center bg-gray-50 px-3 py-2 rounded-md border border-gray-100">
                        <span className="text-sm font-medium text-gray-800">{invType}</span>
                        <button onClick={() => handleRemoveInvitationType(invType)} type="button" className="p-1 text-red-500 hover:text-red-700 hover:bg-red-50 rounded">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="pt-6 border-t border-gray-100 mt-6">
                <label className="block text-sm font-medium text-gray-700 mb-1">Tambah Sesi Acara</label>
                <div className="flex gap-2">
                  <input 
                    value={newSession} 
                    onChange={e => setNewSession(e.target.value)} 
                    onKeyDown={e => e.key === 'Enter' && (e.preventDefault(), handleAddSession())}
                    type="text" 
                    className="flex-1 border border-gray-300 rounded-md px-3 py-2 focus:ring-indigo-500 focus:border-indigo-500" 
                    placeholder="Contoh: Akad Nikah, Resepsi, Ngunduh Mantu..." 
                  />
                  <button onClick={handleAddSession} type="button" className="px-4 py-2 bg-gray-100 text-gray-700 rounded-md hover:bg-gray-200 font-medium">
                    Tambah
                  </button>
                </div>
              </div>

              <div className="mt-4">
                <h4 className="text-sm font-medium text-gray-700 mb-2">Daftar Sesi Acara:</h4>
                {sessions.length === 0 ? (
                  <p className="text-sm text-gray-500 italic">Belum ada sesi ditambahkan.</p>
                ) : (
                  <ul className="space-y-2">
                    {sessions.map(session => (
                      <li key={session} className="flex justify-between items-center bg-gray-50 px-3 py-2 rounded-md border border-gray-100">
                        <span className="text-sm font-medium text-gray-800">{session}</span>
                        <button onClick={() => handleRemoveSession(session)} className="p-1 text-red-500 hover:text-red-700 hover:bg-red-50 rounded">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}

          {activeTab === 'tables' && (
            <div className="space-y-5">
              {/* Header Banner */}
              <div className="bg-gradient-to-r from-amber-50 via-orange-50/60 to-indigo-50/50 border border-amber-200/80 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-xs">
                    <Crown className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className="text-sm font-bold text-slate-900">
                        Manajemen Meja Tamu VIP / VVIP &amp; Tempat Duduk
                      </h4>
                      <span className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider rounded-full bg-amber-200/80 text-amber-900">
                        Beta
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                      Atur daftar meja (VVIP, VIP, Keluarga) beserta kapasitas kursi. Saat QR tamu di-scan oleh petugas penerima tamu (Usher), nomor meja &amp; jumlah kursi akan otomatis muncul di layar Scanner.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleGenerateVipPresetTables}
                  className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-amber-900 bg-white hover:bg-amber-100/70 border border-amber-300 rounded-lg shadow-2xs transition-colors cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                  <span>+ Buat Preset Meja VVIP &amp; VIP</span>
                </button>
              </div>

              {/* 1. Form Tambah Meja Baru */}
              <div className="border border-slate-200 rounded-xl p-4 sm:p-5 bg-white shadow-2xs space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                  <div>
                    <h4 className="text-sm font-bold text-slate-900">
                      1. Tambah &amp; Konfigurasi Daftar Meja
                    </h4>
                    <p className="text-xs text-slate-500">
                      Tentukan nama/nomor meja, zona kategori, kapasitas maksimal kursi (Pax), dan catatan posisi untuk Usher.
                    </p>
                  </div>
                  <span className="text-xs font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 px-2.5 py-1 rounded-lg">
                    Total: {seatingTables.length} Meja ({seatingTables.reduce((a, t) => a + (Number(t.capacity) || 0), 0)} Kursi)
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                  <div className="sm:col-span-3">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Nama / Kode Meja *
                    </label>
                    <input
                      type="text"
                      value={newTableName}
                      onChange={(e) => setNewTableName(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), handleAddSeatingTable())}
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-indigo-500 focus:border-indigo-500"
                      placeholder="Contoh: Meja VVIP 1"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Zona Meja
                    </label>
                    <select
                      value={newTableZone}
                      onChange={(e) => setNewTableZone(e.target.value as any)}
                      className="w-full border border-slate-300 rounded-lg px-2.5 py-2 text-sm bg-white focus:ring-indigo-500 focus:border-indigo-500"
                    >
                      <option value="VVIP">👑 VVIP</option>
                      <option value="VIP">⭐ VIP</option>
                      <option value="Keluarga">👨‍👩‍👧‍👦 Keluarga</option>
                      <option value="Reguler">🪑 Reguler</option>
                    </select>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Kapasitas (Kursi)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={newTableCapacity}
                      onChange={(e) => setNewTableCapacity(e.target.value)}
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-indigo-500 focus:border-indigo-500"
                      placeholder="10"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Bentuk Meja
                    </label>
                    <select
                      value={newTableShape}
                      onChange={(e) => setNewTableShape(e.target.value as 'round' | 'long')}
                      className="w-full border border-slate-300 rounded-lg px-2.5 py-2 text-sm bg-white focus:ring-indigo-500 focus:border-indigo-500"
                    >
                      <option value="round">Round Table</option>
                      <option value="long">Long Table</option>
                    </select>
                  </div>

                  <div className="sm:col-span-3">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Catatan Posisi (Panduan Usher)
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={newTableLocationNote}
                        onChange={(e) => setNewTableLocationNote(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), handleAddSeatingTable())}
                        className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-indigo-500 focus:border-indigo-500"
                        placeholder="Depan Pelaminan Kanan"
                      />
                      <button
                        type="button"
                        onClick={handleAddSeatingTable}
                        className="shrink-0 inline-flex items-center gap-1 px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-lg transition-colors cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                        <span>Tambah</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Daftar Kartu Visual Meja */}
                {seatingTables.length === 0 ? (
                  <div className="text-center py-8 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                    <Armchair className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                    <p className="text-sm font-semibold text-slate-700">
                      Belum ada meja yang dikonfigurasi
                    </p>
                    <p className="text-xs text-slate-500 mt-1">
                      Klik tombol <strong>+ Buat Preset Meja VVIP &amp; VIP</strong> di kanan atas atau tambahkan meja secara manual di atas.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-2">
                    {seatingTables.map((tbl) => {
                      const assignedGuests = modalEventGuests.filter(
                        (g) => (g.tableNumber || '') === tbl.name && g.rsvpStatus !== 'declined'
                      );
                      const occupiedSeats = assignedGuests.reduce(
                        (acc, g) => acc + Math.max(1, Number(g.pax) || 1),
                        0
                      );
                      const checkedInSeats = assignedGuests
                        .filter((g) => g.attended)
                        .reduce((acc, g) => acc + Math.max(1, Number(g.pax) || 1), 0);
                      const ratio = Math.min(100, Math.round((occupiedSeats / Math.max(1, tbl.capacity)) * 100));
                      const isFull = occupiedSeats >= tbl.capacity;

                      const badgeClass =
                        tbl.zone === 'VVIP'
                          ? 'bg-amber-100 text-amber-900 border-amber-300'
                          : tbl.zone === 'VIP'
                          ? 'bg-indigo-100 text-indigo-900 border-indigo-300'
                          : tbl.zone === 'Keluarga'
                          ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                          : 'bg-slate-100 text-slate-700 border-slate-300';

                      return (
                        <div
                          key={tbl.id}
                          className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 flex flex-col justify-between space-y-3 hover:border-indigo-300 transition-colors"
                        >
                          <div>
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="flex items-center gap-1.5">
                                  <span className="text-sm font-bold text-slate-900">{tbl.name}</span>
                                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${badgeClass}`}>
                                    {tbl.zone}
                                  </span>
                                </div>
                                <p className="text-[11px] text-slate-500 mt-0.5">
                                  {tbl.shape === 'long' ? 'Long Table' : 'Round Table'}
                                  {tbl.locationNote ? ` • 📍 ${tbl.locationNote}` : ''}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleRemoveSeatingTable(tbl.id)}
                                className="p-1 text-slate-400 hover:text-rose-600 rounded hover:bg-rose-50 transition-colors cursor-pointer"
                                title="Hapus Meja"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>

                            {/* Capacity Bar */}
                            <div className="mt-3">
                              <div className="flex items-center justify-between text-xs mb-1">
                                <span className="font-semibold text-slate-700">
                                  Terisi: <strong className={isFull ? 'text-rose-600' : 'text-indigo-700'}>{occupiedSeats}</strong> / {tbl.capacity} Kursi
                                </span>
                                {editingEventId && (
                                  <span className="text-[11px] text-emerald-700 font-medium">
                                    Hadir: {checkedInSeats} org
                                  </span>
                                )}
                              </div>
                              <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
                                <div
                                  className={`h-full rounded-full transition-all ${
                                    isFull
                                      ? 'bg-rose-500'
                                      : ratio >= 80
                                      ? 'bg-amber-500'
                                      : 'bg-emerald-500'
                                  }`}
                                  style={{ width: `${ratio}%` }}
                                />
                              </div>
                            </div>

                            {/* Assigned Guests Pills */}
                            {editingEventId && (
                              <div className="mt-2.5 pt-2 border-t border-slate-200/80">
                                {assignedGuests.length === 0 ? (
                                  <p className="text-[11px] text-slate-400 italic">
                                    Belum ada tamu di meja ini
                                  </p>
                                ) : (
                                  <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                                    {assignedGuests.map((ag) => (
                                      <span
                                        key={ag.id}
                                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-white border border-slate-200 text-slate-800 shadow-2xs"
                                      >
                                        <span className="truncate max-w-[120px]">{ag.name}</span>
                                        <span className="text-[10px] font-bold text-indigo-600">
                                          ({Math.max(1, Number(ag.pax) || 1)})
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() => handleAssignGuestToTable(ag, '')}
                                          className="text-slate-400 hover:text-rose-600 ml-0.5 cursor-pointer"
                                          title="Lepas dari meja"
                                        >
                                          ×
                                        </button>
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* 2. Penentuan Tempat Duduk Tamu (Muncul saat Edit Acara) */}
              <div className="border border-slate-200 rounded-xl p-4 sm:p-5 bg-white shadow-2xs space-y-3.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <div>
                    <h4 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                      <Users className="w-4 h-4 text-indigo-600" />
                      <span>2. Penentuan Meja &amp; Tempat Duduk Tamu</span>
                    </h4>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Pilih meja untuk masing-masing tamu VIP/VVIP. Perubahan penempatan meja langsung tersimpan otomatis ke data tamu.
                    </p>
                  </div>

                  {editingEventId && (
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={tableGuestFilter}
                        onChange={(e) => setTableGuestFilter(e.target.value as any)}
                        className="border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-semibold bg-white text-slate-700"
                      >
                        <option value="vip_vvip">👑 Filter: Tamu VIP &amp; VVIP</option>
                        <option value="unassigned">⏳ Belum Dapat Meja</option>
                        <option value="assigned">✅ Sudah Dapat Meja</option>
                        <option value="all">📋 Semua Tamu ({modalEventGuests.length})</option>
                      </select>

                      <div className="relative">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={tableGuestSearch}
                          onChange={(e) => setTableGuestSearch(e.target.value)}
                          placeholder="Cari nama tamu..."
                          className="pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg w-44 focus:ring-indigo-500 focus:border-indigo-500"
                        />
                      </div>
                    </div>
                  )}
                </div>

                {!editingEventId ? (
                  <div className="p-4 rounded-xl bg-amber-50/70 border border-amber-200 text-xs text-amber-900">
                    💡 <strong>Tips:</strong> Simpan acara baru ini terlebih dahulu, lalu tambahkan daftar tamu. Setelah itu Anda dapat langsung menempatkan tamu ke meja yang sudah disiapkan.
                  </div>
                ) : loadingModalGuests ? (
                  <p className="text-xs text-slate-500 py-6 text-center">
                    Memuat daftar tamu acara...
                  </p>
                ) : modalEventGuests.length === 0 ? (
                  <p className="text-xs text-slate-500 py-6 text-center italic">
                    Belum ada data tamu pada acara ini. Silakan tambahkan atau import tamu terlebih dahulu di halaman Detail Acara.
                  </p>
                ) : (
                  <div className="max-h-72 overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-100">
                    {(() => {
                      const filtered = modalEventGuests.filter((g) => {
                        const matchSearch =
                          !tableGuestSearch.trim() ||
                          (g.name || '').toLowerCase().includes(tableGuestSearch.trim().toLowerCase()) ||
                          (g.category || '').toLowerCase().includes(tableGuestSearch.trim().toLowerCase()) ||
                          (g.tableNumber || '').toLowerCase().includes(tableGuestSearch.trim().toLowerCase());
                        if (!matchSearch) return false;
                        if (tableGuestFilter === 'vip_vvip') {
                          return /vip|vvip|keluarga/i.test(g.category || '');
                        }
                        if (tableGuestFilter === 'unassigned') {
                          return !g.tableNumber;
                        }
                        if (tableGuestFilter === 'assigned') {
                          return Boolean(g.tableNumber);
                        }
                        return true;
                      });

                      if (filtered.length === 0) {
                        return (
                          <div className="py-6 text-center text-xs text-slate-500">
                            Tidak ada tamu pada filter ini. Coba ubah filter ke <strong>Semua Tamu</strong>.
                          </div>
                        );
                      }

                      return filtered.slice(0, 100).map((g) => {
                        const gPax = Math.max(1, Number(g.pax) || 1);
                        return (
                          <div
                            key={g.id}
                            className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-slate-50"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-bold text-slate-900 truncate">
                                  {g.name}
                                </span>
                                {g.category && (
                                  <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
                                    {g.category}
                                  </span>
                                )}
                                <span className="px-2 py-0.5 text-[10px] font-semibold rounded bg-slate-100 text-slate-700">
                                  {gPax} Kursi (Pax)
                                </span>
                              </div>
                              {g.address && (
                                <p className="text-[11px] text-slate-400 truncate mt-0.5">
                                  {g.address}
                                </p>
                              )}
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <select
                                value={g.tableNumber || ''}
                                disabled={updatingGuestSeatId === g.id || seatingTables.length === 0}
                                onChange={(e) => handleAssignGuestToTable(g, e.target.value)}
                                className={`border rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                                  g.tableNumber
                                    ? 'border-amber-400 bg-amber-50/70 text-amber-900'
                                    : 'border-slate-300 bg-white text-slate-700'
                                }`}
                              >
                                <option value="">-- Belum Pilih Meja --</option>
                                {seatingTables.map((tbl) => {
                                  const used = modalEventGuests
                                    .filter(
                                      (other) =>
                                        other.id !== g.id &&
                                        (other.tableNumber || '') === tbl.name &&
                                        other.rsvpStatus !== 'declined'
                                    )
                                    .reduce((acc, other) => acc + Math.max(1, Number(other.pax) || 1), 0);
                                  const remaining = Math.max(0, tbl.capacity - used);
                                  return (
                                    <option key={tbl.id} value={tbl.name}>
                                      {tbl.name} ({tbl.zone}) — Sisa {remaining}/{tbl.capacity} kursi
                                    </option>
                                  );
                                })}
                              </select>
                            </div>
                          </div>
                        );
                      });
                    })()}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="mt-8 pt-5 border-t border-gray-100 flex justify-end gap-3">
          <button 
            type="button" 
            onClick={() => closeEventModal(true)} 
            className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50"
          >
            Batal
          </button>
          <button 
            type="button" 
            onClick={handleSaveEvent}
            className="px-4 py-2 text-sm font-medium text-white bg-indigo-600 border border-transparent rounded-md hover:bg-indigo-700"
          >
            {editingEventId ? "Simpan Perubahan" : "Simpan Acara"}
          </button>
        </div>
        </div>
      )}

      {eventToDelete && !isCreating && (
        <div className="bg-white rounded-xl border border-gray-200 shadow-xs p-5 sm:p-6 max-w-xl mx-auto">
          <div className="p-4 bg-red-50 border border-red-100 rounded-lg text-red-800 mb-6 text-sm">
            <p>Apakah Anda yakin ingin menghapus acara ini? Tindakan ini tidak dapat dibatalkan.</p>
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
            <button
              type="button"
              onClick={() => {
                setEventToDelete(null);
                showCancelAlert('Penghapusan acara telah dibatalkan.');
              }}
              className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleDeleteEvent}
              className="px-4 py-2 text-sm font-medium text-white bg-red-600 border border-transparent rounded-md hover:bg-red-700 cursor-pointer"
            >
              Ya, Hapus
            </button>
          </div>
        </div>
      )}

      {!hasActiveEventSubView && (
        <>
      
      {loading ? (
        <div className="bg-white p-8 text-center rounded-xl shadow-xs border border-gray-200">
          <p className="text-gray-500 text-sm">Memuat data acara...</p>
        </div>
      ) : events.length === 0 ? (
        <div className="bg-white p-12 text-center rounded-xl shadow-xs border border-gray-200 space-y-4">
          <p className="text-gray-600 text-sm max-w-lg mx-auto">
            {appUser?.role === 'staff'
              ? 'Belum ada acara yang ditugaskan kepada akun Anda. Silakan hubungi Admin atau Owner untuk penugasan acara.'
              : isVendorManagedClient(appUser)
              ? 'Belum ada acara yang terdaftar untuk akun Anda. Acara Anda akan disiapkan oleh penyelenggara (Owner / Admin).'
              : isSelfRegisteredClient(appUser)
              ? ((appUser?.eventCredit !== undefined ? appUser.eventCredit : (appUser?.eventQuota || 0)) > 0
                  ? 'Kuota acara Anda sudah aktif! Klik tombol "Create Event" di atas untuk mulai membuat acara pernikahan dan membuka Wedding Planner.'
                  : 'Anda belum memiliki acara. Silakan lakukan Top-Up Paket terlebih dahulu untuk mendapatkan kuota pembuatan acara dan membuka Wedding Planner.')
              : 'Belum ada acara yang dibuat. Silakan klik tombol "Create Event" untuk membuat acara baru.'}
          </p>
          {isSelfRegisteredClient(appUser) && (
            <div>
              {(appUser?.eventCredit !== undefined ? appUser.eventCredit : (appUser?.eventQuota || 0)) > 0 ? (
                <button
                  type="button"
                  onClick={openCreateModal}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#8C3A50] hover:bg-[#722B3E] text-white text-sm font-semibold transition-colors shadow-xs cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Buat Acara Pertama</span>
                </button>
              ) : (
                <Link
                  to="/auth/login/services/catalog"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#8C3A50] hover:bg-[#722B3E] text-white text-sm font-semibold transition-colors shadow-xs"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>Top-Up Paket Sekarang</span>
                </Link>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="bg-white shadow-xs rounded-xl border border-gray-200 overflow-hidden">
          {filteredEvents.length === 0 ? (
            <div className="p-12 text-center space-y-3">
              <div className="w-11 h-11 rounded-full bg-gray-100 text-gray-400 flex items-center justify-center mx-auto">
                <Search className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-semibold text-gray-800">Tidak ada acara yang cocok</p>
                <p className="text-xs text-gray-500">
                  Coba ubah kata kunci pencarian, status, atau rentang tanggal acara.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSearchTerm('');
                  setStatusFilter('all');
                  setStartDate('');
                  setEndDate('');
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-indigo-600 bg-indigo-50 hover:bg-indigo-100 rounded-lg transition-colors cursor-pointer"
              >
                Reset Pencarian &amp; Filter
              </button>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-gray-200">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-4 py-3.5 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider w-12">No</th>
                      <th className="px-4 py-3.5 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Thumbnail</th>
                      <th className="px-4 py-3.5 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Tgl Dibuat</th>
                      <th className="px-4 py-3.5 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Nama Acara</th>
                      <th className="px-4 py-3.5 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Vendor</th>
                      <th className="px-4 py-3.5 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Tgl Acara</th>
                      <th className="px-4 py-3.5 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Masa Aktif</th>
                      <th className="px-4 py-3.5 text-right text-xs font-semibold text-gray-500 uppercase tracking-wider">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {paginatedEvents.map((event, index) => {
                      const vendorInfo = getEventVendorInfo(event);
                      return (
                      <tr key={event.id} className="hover:bg-gray-50 transition-colors">
                        <td className="px-4 py-3.5 whitespace-nowrap text-sm text-gray-500">{startIndex + index + 1}</td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <Link to={`/auth/login/events/${event.id}`} className="block w-fit group">
                            {event.thumbnailUrl ? (
                              <img
                                src={event.thumbnailUrl}
                                alt={event.title}
                                className="w-14 h-10 rounded-lg object-cover border border-gray-200 shadow-2xs bg-gray-50 group-hover:ring-2 group-hover:ring-indigo-500/40 transition-all"
                              />
                            ) : (
                              <div
                                className="w-14 h-10 rounded-lg border border-dashed border-gray-300 bg-gray-50 flex flex-col items-center justify-center text-gray-400 group-hover:border-indigo-300 group-hover:text-indigo-500 transition-colors"
                                title="Belum ada thumbnail kustom"
                              >
                                <ImageIcon className="w-4 h-4" />
                              </div>
                            )}
                          </Link>
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap text-sm text-gray-500">
                          {event.createdAt && parseFirestoreDate(event.createdAt) ? format(parseFirestoreDate(event.createdAt)!, 'dd MMM yyyy') : '-'}
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <Link to={`/auth/login/events/${event.id}`} className="text-sm font-medium text-gray-900 hover:text-[#8C3A50] transition-colors">
                            {event.title}
                          </Link>
                          {isEventExpired(event) || event.status === 'draft' ? (
                            <div className="mt-0.5 flex items-center gap-1.5">
                              <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200 capitalize">
                                {event.status === 'draft' ? 'Draft' : 'Expired'}
                              </span>
                              {isEventExpired(event) && (
                                <span className="text-[11px] font-medium text-rose-600">
                                  • Masa Aktif Habis
                                </span>
                              )}
                            </div>
                          ) : (
                            <div className="text-xs font-medium text-emerald-700 capitalize mt-0.5">
                              {event.status || 'Published'}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap text-sm text-gray-700">
                          {vendorInfo ? (
                            <div className="flex items-center gap-2">
                              {vendorInfo.logoUrl ? (
                                <img
                                  src={resolveMediaUrl(vendorInfo.logoUrl)}
                                  alt={vendorInfo.name}
                                  className="w-6 h-6 rounded-md object-contain bg-white border border-gray-200 shrink-0"
                                />
                              ) : (
                                <div className="w-6 h-6 rounded-md bg-indigo-50 text-indigo-700 flex items-center justify-center text-xs font-bold border border-indigo-100 shrink-0">
                                  {vendorInfo.name.charAt(0).toUpperCase()}
                                </div>
                              )}
                              <span className="font-medium text-gray-800">{vendorInfo.name}</span>
                            </div>
                          ) : (
                            <span className="text-gray-400">-</span>
                          )}
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap text-sm text-gray-500">
                          {parseFirestoreDate(event.date) ? format(parseFirestoreDate(event.date)!, 'dd MMM yyyy') : '-'}
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap text-sm">
                          {(() => {
                            const resolvedExpiry = resolveEventActiveUntil(event);
                            if (!resolvedExpiry) return <span className="text-gray-400">-</span>;
                            const expired = isEventExpired(event);
                            const daysLeft = getDaysRemaining(event);
                            return (
                              <div className="space-y-1">
                                <div className="text-gray-800 font-medium text-xs">
                                  {format(resolvedExpiry, 'dd MMM yyyy')}
                                </div>
                            {expired ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                                <AlertTriangle className="w-2.5 h-2.5" />
                                Kedaluwarsa
                              </span>
                            ) : daysLeft <= 7 ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                                <Clock className="w-2.5 h-2.5" />
                                Sisa {daysLeft} hari
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                Aktif • {daysLeft} hr
                              </span>
                            )}
                          </div>
                        );
                      })()}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap text-right text-sm font-medium">
                      <div className="flex items-center justify-end space-x-2">
                         {(isEventExpired(event) || event.status === 'draft') && appUser?.role !== 'staff' && (
                           <Link
                             to={`/auth/login/services/catalog?renewEvent=${event.id}`}
                             className="text-[#8C3A50] hover:text-[#722B3E] flex items-center justify-center p-1 rounded-full hover:bg-rose-50 transition-colors"
                             title="Top-Up Paket / Perpanjang Masa Aktif"
                             aria-label="Top-Up Paket / Perpanjang Masa Aktif"
                           >
                             <RefreshCw className="w-4 h-4" />
                           </Link>
                         )}
                         {appUser?.role === 'staff' && appUser?.staffType === 'souvenir' ? (
                           <Link to={`/auth/login/events/${event.id}?tab=souvenir`} className="inline-flex items-center gap-1.5 px-3 py-1 bg-purple-50 text-purple-700 hover:bg-purple-100 rounded-full text-xs font-semibold transition-colors" title="Kelola Souvenir">
                             <Gift className="w-3.5 h-3.5" /> Kelola Souvenir
                           </Link>
                         ) : (
                           <Link to={`/auth/login/events/${event.id}`} className="text-indigo-600 hover:text-indigo-900 flex items-center justify-center p-1 rounded-full hover:bg-indigo-50 transition-colors" title="Detail Acara">
                             <Eye className="w-4 h-4" />
                           </Link>
                         )}
                         {canUserCreateEvent(appUser) && (() => {
                           const isRowLocked = appUser?.role !== 'superadmin' && isEventInactiveOrExpired(event);
                           if (isRowLocked) {
                             return null;
                           }
                           return (
                             <>
                               {appUser?.role !== 'client' && (
                                 <Link
                                   to={`/auth/login/events/${event.id}/send-access`}
                                   className="text-[#8C3A50] hover:text-[#722B3E] flex items-center justify-center p-1 rounded-full hover:bg-rose-50 transition-colors"
                                   title="Kirim Akses ke Client"
                                 >
                                   <Send className="w-4 h-4" />
                                 </Link>
                               )}
                               <button 
                                   onClick={() => openEditModal(event)} 
                                   className="text-blue-600 hover:text-blue-900 flex items-center justify-center p-1 rounded-full hover:bg-blue-50 transition-colors" 
                                   title="Edit Acara"
                               >
                                 <Edit className="w-4 h-4" />
                               </button>
                               <button 
                                   onClick={(e) => promptDeleteEvent(event.id!, e)} 
                                   className="text-red-600 hover:text-red-900 flex items-center justify-center p-1 rounded-full hover:bg-red-50 transition-colors" 
                                   title="Hapus Acara"
                               >
                                 <Trash2 className="w-4 h-4" />
                               </button>
                             </>
                           );
                         })()}
                      </div>
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Pagination Footer */}
          <div className="px-4 py-3.5 flex flex-col sm:flex-row items-center justify-between border-t border-gray-200 sm:px-5 gap-3 bg-gray-50/50">
            <div className="flex flex-wrap items-center gap-2 text-sm text-gray-600">
              <span>
                Menampilkan <span className="font-semibold text-gray-900">{filteredEvents.length === 0 ? 0 : startIndex + 1}</span> – <span className="font-semibold text-gray-900">{endIndex}</span> dari <span className="font-semibold text-indigo-600">{filteredEvents.length}</span> acara
              </span>
              {hasActiveFilter && (
                <>
                  <span className="text-xs text-gray-400">({events.length} total)</span>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchTerm('');
                      setStatusFilter('all');
                      setStartDate('');
                      setEndDate('');
                    }}
                    className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 underline cursor-pointer"
                  >
                    Reset
                  </button>
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {totalPages > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() => setCurrentPage(1)}
                    disabled={safeCurrentPage === 1}
                    className="px-2.5 py-1.5 border border-gray-200 text-xs font-medium rounded-lg text-gray-700 bg-white hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                    title="Halaman Pertama"
                  >
                    «
                  </button>
                  <button
                    type="button"
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    disabled={safeCurrentPage === 1}
                    className="px-3 py-1.5 border border-gray-200 text-xs font-medium rounded-lg text-gray-700 bg-white hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                  >
                    Sebelumnya
                  </button>
                  <span className="px-3 py-1.5 text-xs font-medium text-gray-600 bg-white border border-gray-200 rounded-lg">
                    Hal <span className="text-indigo-600 font-bold">{safeCurrentPage}</span> / {totalPages}
                  </span>
                  <button
                    type="button"
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    disabled={safeCurrentPage === totalPages}
                    className="px-3 py-1.5 border border-gray-200 text-xs font-medium rounded-lg text-gray-700 bg-white hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                  >
                    Selanjutnya
                  </button>
                  <button
                    type="button"
                    onClick={() => setCurrentPage(totalPages)}
                    disabled={safeCurrentPage === totalPages}
                    className="px-2.5 py-1.5 border border-gray-200 text-xs font-medium rounded-lg text-gray-700 bg-white hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                    title="Halaman Terakhir"
                  >
                    »
                  </button>
                </>
              )}
              {hasMore && (
                <button
                  type="button"
                  onClick={handleLoadMore}
                  disabled={loadingMore}
                  className="px-3 py-1.5 bg-indigo-50 text-indigo-600 border border-indigo-100 rounded-lg hover:bg-indigo-100 text-xs font-semibold disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {loadingMore ? 'Memuat...' : 'Muat Lebih Banyak'}
                </button>
              )}
            </div>
          </div>
          </>
          )}
        </div>
      )}
        </>
      )}
    </div>
  );
}
