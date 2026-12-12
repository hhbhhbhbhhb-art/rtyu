import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Award,
  BatteryCharging,
  Camera,
  CheckCircle2,
  Clock,
  Download,
  Gamepad2,
  Hammer,
  Heart,
  Home,
  Instagram,
  Landmark,
  Lightbulb,
  Lock,
  MessageCircle,
  Palette,
  Play,
  Plus,
  Search,
  Send,
  Signal,
  Sparkles,
  Store,
  Unlock,
  Wrench,
  X,
  XCircle,
  Youtube,
} from 'lucide-react';
import {
  CLUBS,
  INITIAL_CARS,
  INITIAL_PROPERTIES,
  LAND_BUILD_OPTIONS,
  POSITION_LABELS_AR,
} from '../data/clubs';
import {
  fetchMySuggestionsApi,
  sendSuggestionMessageApi,
  submitSuggestionApi,
} from '../engine/accountStorage';
import {
  computeMarketValue,
  DEFAULT_INSTALLED_APPS,
  getClubById,
  getWeeklyPassiveIncome,
  isTransferWindowOpen,
} from '../engine/careerLogic';
import {
  CareerState,
  GameMakerProject,
  GameSuggestion,
  PhoneAppId,
  PhoneState,
  SocialPost,
  SuggestionCategory,
} from '../types/career';
import { soundFX } from '../utils/audio';

export type PhoneScreenRoute = 'lock' | 'home' | 'store' | PhoneAppId;

interface PhoneModalProps {
  career: CareerState;
  token: string;
  initialRoute?: PhoneScreenRoute;
  onClose: () => void;
  onMarkMessagesRead: () => void;
  onOpenOffer: (offerId: string) => void;
  onPostSocial: (text: string, photoTag?: SocialPost['photoTag']) => void;
  onResolveSocialDilemma: (choiceId: 'humble' | 'bold' | 'viral') => void;
  onUpdatePhoneState: (updater: (prev: PhoneState) => PhoneState) => void;
  onWatchVideoReward?: (videoId: string) => void;
}

interface AppCatalogEntry {
  id: PhoneAppId;
  name: string;
  subtitle: string;
  sizeMb: string;
  accentBg: string;
  badgeText?: string;
}

const APP_CATALOG: AppCatalogEntry[] = [
  {
    id: 'whatsapp',
    name: 'واتساب',
    subtitle: 'وكيل الأعمال، العروض، والعائلة',
    sizeMb: '42 MB',
    accentBg: 'bg-emerald-600',
  },
  {
    id: 'bank',
    name: 'المحفظة والبنك',
    subtitle: 'الرصيد، الرواتب، والقيمة السوقية',
    sizeMb: '24 MB',
    accentBg: 'bg-amber-600',
  },
  {
    id: 'instagram',
    name: 'إنستغرام',
    subtitle: 'صور النجوم، التفاعل، والقرارات الإعلامية',
    sizeMb: '68 MB',
    accentBg: 'bg-gradient-to-tr from-amber-500 via-rose-500 to-purple-600',
  },
  {
    id: 'youtube',
    name: 'يوتيوب',
    subtitle: 'ملخصات الأهداف والمقابلات الكروية',
    sizeMb: '84 MB',
    accentBg: 'bg-rose-600',
  },
  {
    id: 'minigame',
    name: 'ألعاب مصغرة',
    subtitle: 'تحدي المرمى السريع داخل الجوال',
    sizeMb: '19 MB',
    accentBg: 'bg-indigo-600',
  },
  {
    id: 'gemini',
    name: 'جمناي الذكي',
    subtitle: 'مستشار تكتيكي ومالي لمسيرتك',
    sizeMb: '35 MB',
    accentBg: 'bg-gradient-to-tr from-sky-500 to-indigo-600',
  },
  {
    id: 'google',
    name: 'قوقل',
    subtitle: 'ابحث عن الأندية، المنافسين، والعقارات',
    sizeMb: '29 MB',
    accentBg: 'bg-sky-600',
  },
  {
    id: 'gamemaker',
    name: 'صانع الألعاب',
    subtitle: 'صمّم لعبتك المصغرة وجربها فوراً',
    sizeMb: '54 MB',
    accentBg: 'bg-violet-600',
  },
  {
    id: 'suggestions',
    name: 'صندوق الأفكار',
    subtitle: 'اقترح إضافات ودردش مع فريق التطوير',
    sizeMb: '18 MB',
    accentBg: 'bg-amber-500',
  },
];

const WALLPAPER_STYLES: Record<NonNullable<PhoneState['wallpaper']>, { label: string; cls: string }> = {
  emerald: {
    label: 'أخضر الملعب',
    cls: 'bg-gradient-to-b from-emerald-950 via-[#08131d] to-[#060b12]',
  },
  midnight: {
    label: 'ليل احترافي',
    cls: 'bg-gradient-to-b from-slate-900 via-[#0b1329] to-[#050811]',
  },
  gold: {
    label: 'ذهبي الأسطورة',
    cls: 'bg-gradient-to-b from-amber-950/80 via-[#15120c] to-[#070a0f]',
  },
  sunset: {
    label: 'شفق الأضواء',
    cls: 'bg-gradient-to-b from-rose-950/75 via-[#140d1d] to-[#060a12]',
  },
};

export default function PhoneModal({
  career,
  token,
  initialRoute = 'lock',
  onClose,
  onMarkMessagesRead,
  onOpenOffer,
  onPostSocial,
  onResolveSocialDilemma,
  onUpdatePhoneState,
  onWatchVideoReward,
}: PhoneModalProps) {
  const [route, setRoute] = useState<PhoneScreenRoute>(initialRoute);
  const [installingApp, setInstallingApp] = useState<PhoneAppId | null>(null);
  const [clockText, setClockText] = useState(() => {
    const d = new Date();
    return d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  });

  useEffect(() => {
    const t = window.setInterval(() => {
      const d = new Date();
      setClockText(d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }));
    }, 15000);
    return () => window.clearInterval(t);
  }, []);

  const phoneState: PhoneState = career.phoneState ?? {
    installedApps: [...DEFAULT_INSTALLED_APPS],
    wallpaper: 'emerald',
    instagramLikes: {},
    instagramComments: {},
    watchedVideoIds: [],
    gameMakerProjects: [],
    miniGameHighScore: 0,
    whatsappReplies: {},
  };

  const installedSet = useMemo(
    () => new Set<PhoneAppId>(phoneState.installedApps ?? DEFAULT_INSTALLED_APPS),
    [phoneState.installedApps]
  );

  // WhatsApp state
  const [waReplyDrafts, setWaReplyDrafts] = useState<Record<string, string>>({});

  // Instagram state
  const [igDraft, setIgDraft] = useState('');
  const [igTag, setIgTag] = useState<NonNullable<SocialPost['photoTag']>>('match');
  const [igCommentDrafts, setIgCommentDrafts] = useState<Record<string, string>>({});

  // YouTube state
  const [activeVideoId, setActiveVideoId] = useState<string | null>(null);

  // Mini-Game state
  const [mgRunning, setMgRunning] = useState(false);
  const [mgTimeLeft, setMgTimeLeft] = useState(20);
  const [mgScore, setMgScore] = useState(0);
  const [mgTargetPos, setMgTargetPos] = useState({ x: 50, y: 50 });

  // Gemini Advisor state
  const [geminiMessages, setGeminiMessages] = useState<Array<{ role: 'user' | 'bot'; text: string }>>([
    {
      role: 'bot',
      text: `أهلاً كابتن ${career.profile.fullName}! أنا مستشارك الذكي جمناي. أستطيع تحليل تقييمك (${career.ovr} OVR)، منافسك في الدوري، عروض الانتقال، وأفضل العقارات لثروتك.`,
    },
  ]);
  const [geminiInput, setGeminiInput] = useState('');

  // Google Search state
  const [searchQuery, setSearchQuery] = useState('');

  // Game Maker state
  const [gmTitle, setGmTitle] = useState('');
  const [gmGenre, setGmGenre] = useState<GameMakerProject['genre']>('كرة قدم أركيد');
  const [gmSpeed, setGmSpeed] = useState(5);
  const [gmDiff, setGmDiff] = useState(3);
  const [gmColor, setGmColor] = useState('#10b981');
  const [gmGoalPoints, setGmGoalPoints] = useState(12);
  const [playingGmProject, setPlayingGmProject] = useState<GameMakerProject | null>(null);
  const [gmPlayScore, setGmPlayScore] = useState(0);
  const [gmPlaySecs, setGmPlaySecs] = useState(15);
  const [gmTargetCoords, setGmTargetCoords] = useState({ x: 45, y: 48 });

  // Suggestions Chat state
  const [sugCategory, setSugCategory] = useState<SuggestionCategory>('game_feature');
  const [sugTitle, setSugTitle] = useState('');
  const [sugDetails, setSugDetails] = useState('');
  const [sugItems, setSugItems] = useState<GameSuggestion[]>([]);
  const [sugLoading, setSugLoading] = useState(false);
  const [sugSubmitting, setSugSubmitting] = useState(false);
  const [sugChatDrafts, setSugChatDrafts] = useState<Record<string, string>>({});
  const [sugSendingId, setSugSendingId] = useState<string | null>(null);
  const [sugStatusMsg, setSugStatusMsg] = useState<string | null>(null);

  const club = getClubById(career.contract.clubId);
  const passive = getWeeklyPassiveIncome(career);
  const windowStatus = isTransferWindowOpen(career.week, career.contract.yearsRemaining);
  const unreadMsgs = career.agentMessages.filter((m) => !m.read).length;
  const mv =
    career.marketValue ??
    computeMarketValue({
      ovr: career.ovr,
      profile: career.profile,
      fame: career.fame,
      trophiesCount: career.trophies.length,
      ballonDorsWon: career.ballonDorsWon,
      seasonGoals: career.seasonStats?.goals ?? 0,
    });

  // Mini-game timer
  useEffect(() => {
    if (!mgRunning) return;
    const iv = window.setInterval(() => {
      setMgTimeLeft((prev) => {
        if (prev <= 1) {
          setMgRunning(false);
          onUpdatePhoneState((ps) => ({
            ...ps,
            miniGameHighScore: Math.max(ps.miniGameHighScore ?? 0, mgScore),
          }));
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(iv);
  }, [mgRunning, mgScore, onUpdatePhoneState]);

  // Move mini-game target periodically
  useEffect(() => {
    if (!mgRunning) return;
    const mvIv = window.setInterval(() => {
      setMgTargetPos({
        x: 15 + Math.round(Math.random() * 70),
        y: 18 + Math.round(Math.random() * 64),
      });
    }, 950);
    return () => window.clearInterval(mvIv);
  }, [mgRunning]);

  // Game Maker playable loop
  const gmScoreRef = useRef(0);
  gmScoreRef.current = gmPlayScore;
  useEffect(() => {
    if (!playingGmProject || gmPlaySecs <= 0) return;
    const iv = window.setInterval(() => {
      setGmPlaySecs((s) => {
        if (s <= 1) {
          const finalS = gmScoreRef.current;
          const projId = playingGmProject.id;
          onUpdatePhoneState((ps) => ({
            ...ps,
            gameMakerProjects: (ps.gameMakerProjects ?? []).map((p) =>
              p.id === projId
                ? { ...p, plays: p.plays + 1, highScore: Math.max(p.highScore, finalS) }
                : p
            ),
          }));
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    const jumpMs = Math.max(420, 1400 - playingGmProject.speed * 95);
    const moveIv = window.setInterval(() => {
      setGmTargetCoords({
        x: 14 + Math.round(Math.random() * 72),
        y: 16 + Math.round(Math.random() * 68),
      });
    }, jumpMs);
    return () => {
      window.clearInterval(iv);
      window.clearInterval(moveIv);
    };
  }, [playingGmProject, gmPlaySecs, onUpdatePhoneState]);

  // Suggestions polling when inside suggestions app
  const loadSuggestions = async (silent = false) => {
    if (!token) return;
    if (!silent) setSugLoading(true);
    try {
      const list = await fetchMySuggestionsApi(token);
      setSugItems(list);
    } catch (err) {
      if (!silent) {
        setSugStatusMsg(err instanceof Error ? err.message : 'تعذر تحميل الاقتراحات.');
      }
    } finally {
      if (!silent) setSugLoading(false);
    }
  };

  useEffect(() => {
    if (route !== 'suggestions') return;
    void loadSuggestions(false);
    const timer = window.setInterval(() => {
      void loadSuggestions(true);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [route, token]);

  const handleInstallAndOpen = (appId: PhoneAppId) => {
    if (installedSet.has(appId)) {
      setRoute(appId);
      return;
    }
    setInstallingApp(appId);
    soundFX.playChime();
    window.setTimeout(() => {
      onUpdatePhoneState((ps) => {
        const cur = new Set(ps.installedApps ?? DEFAULT_INSTALLED_APPS);
        cur.add(appId);
        return { ...ps, installedApps: Array.from(cur) };
      });
      setInstallingApp(null);
      setRoute(appId);
    }, 450);
  };

  const renderAppIcon = (id: PhoneAppId, size = 'w-5 h-5') => {
    switch (id) {
      case 'whatsapp':
        return <MessageCircle className={size} />;
      case 'bank':
        return <Landmark className={size} />;
      case 'instagram':
        return <Instagram className={size} />;
      case 'youtube':
        return <Youtube className={size} />;
      case 'minigame':
        return <Gamepad2 className={size} />;
      case 'gemini':
        return <Sparkles className={size} />;
      case 'google':
        return <Search className={size} />;
      case 'gamemaker':
        return <Wrench className={size} />;
      case 'suggestions':
        return <Lightbulb className={size} />;
    }
  };

  // Dynamic YouTube highlights generated from career state
  const youtubeVideos = useMemo(() => {
    const rival = career.rivals?.[0];
    return [
      {
        id: `yt_highlights_${career.season}`,
        title: `أفضل مهارات وأهداف ${career.profile.fullName} مع ${club.shortName} (الموسم ${career.season})`,
        channel: 'ملخصات الملاعب 4K',
        views: `${(120 + career.fame * 9 + career.totalGoals * 14).toLocaleString()}K مشاهدة`,
        duration: '04:18',
        description: `تحليل فني لتطور تقييمك (${career.ovr} OVR) وأبرز لمساتك الهجومية في ${club.leagueName}.`,
      },
      {
        id: `yt_rival_${career.season}`,
        title: rival
          ? `صراع العمالقة: ${career.profile.fullName} × ${rival.name} بالأرقام`
          : `رحلة ${career.profile.fullName} نحو النجومية العالمية`,
        channel: 'ستوديو التحليل الكروي',
        views: `${(85 + career.fame * 6).toLocaleString()}K مشاهدة`,
        duration: '06:42',
        description: rival
          ? `مقارنة رقمية بينك (${career.seasonStats?.goals ?? 0} هدف) ومنافسك المباشر ${rival.name} (${rival.seasonGoals} هدف).`
          : 'نظرة معمقة على تطور المهارات البدنية والفنية في التدريبات.',
      },
      {
        id: `yt_lifestyle_${career.season}`,
        title: `جولة داخل قصر الأسطورة ${career.profile.fullName} وقاعة البطولات`,
        channel: 'عالم النجوم اللايف',
        views: `${(64 + career.trophies.length * 40).toLocaleString()}K مشاهدة`,
        duration: '05:10',
        description: `استعراض لـ ${career.cars.filter((c) => c.owned).length} سيارات فاخرة و ${career.trophies.length} بطولة في الخزانة.`,
      },
    ];
  }, [career, club]);

  // Google Search results
  const googleResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const clubsMatched = CLUBS.filter(
      (c) =>
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.leagueName.toLowerCase().includes(q) ||
        c.country.toLowerCase().includes(q)
    ).slice(0, 5);

    const assetsMatched = [
      ...INITIAL_PROPERTIES.map((p) => ({
        name: p.name,
        tag: p.kind === 'land' ? 'أرض للاستثمار' : 'منزل جاهز',
        price: p.price,
      })),
      ...LAND_BUILD_OPTIONS.map((b) => ({
        name: b.label,
        tag: `بناء أرض · دخل +$${b.weeklyIncome}/أسبوع`,
        price: b.cost,
      })),
      ...INITIAL_CARS.map((c) => ({
        name: c.name,
        tag: `${c.category} · ${c.topSpeedKmh} كم/س`,
        price: c.price,
      })),
    ]
      .filter((a) => !q || a.name.toLowerCase().includes(q) || a.tag.toLowerCase().includes(q))
      .slice(0, 5);

    const rivalsMatched = (career.rivals ?? []).filter(
      (r) => !q || r.name.toLowerCase().includes(q) || getClubById(r.clubId).name.toLowerCase().includes(q)
    );

    return { clubsMatched, assetsMatched, rivalsMatched };
  }, [searchQuery, career.rivals]);

  // Gemini Local Smart Analysis
  const generateGeminiAnswer = (promptText: string) => {
    const lower = promptText.toLowerCase();
    const attrs = career.attributes;
    const weakest = [
      { key: 'السرعة', val: attrs.pace },
      { key: 'التسديد', val: attrs.shooting },
      { key: 'التمرير', val: attrs.passing },
      { key: 'المراوغة', val: attrs.dribbling },
      { key: 'الدفاع', val: attrs.defending },
      { key: 'البدنية', val: attrs.physical },
    ].sort((a, b) => a.val - b.val);

    if (lower.includes('استثمار') || lower.includes('مال') || lower.includes('عقار') || lower.includes('مطعم')) {
      const affordableProp = career.properties.find((p) => !p.owned && career.bankBalance >= p.price);
      const unbuiltLand = career.properties.find((p) => p.owned && p.kind === 'land' && p.buildType === 'none');
      if (unbuiltLand) {
        return `لديك أرض مملوكة (${unbuiltLand.name}) جاهزة للبناء! أنصحك ببناء «مطعم فاخر باسمك» أو «محلات تجارية» في تبويب العقارات لتحصل على دخل أسبوعي مستمر وتقارير أرباح مباشرة.`;
      }
      if (affordableProp) {
        return `رصيدك الحالي ($${career.bankBalance.toLocaleString()}) يسمح بشراء «${affordableProp.name}» بسعر $${affordableProp.price.toLocaleString()}. الدخل السلبي الأسبوعي سيتجاوز مصاريفك مع الوقت!`;
      }
      return `رصيدك $${career.bankBalance.toLocaleString()} ودخلك السلبي الأسبوعي $${passive.toLocaleString()}. واصل تسجيل الأهداف وحملات الرعاية للوصول إلى $195,000 وشراء أول أرض تجارية!`;
    }

    if (lower.includes('انتقال') || lower.includes('عرض') || lower.includes('عقد')) {
      return windowStatus.open
        ? `سوق الانتقالات مفتوح الآن (${windowStatus.label})! قيمتك السوقية تبلغ $${mv.toLocaleString()} ولديك ${career.offers.length} عروض حالية. لا تتنازل عن راتب أقل من تقييمك (${career.ovr} OVR).`
        : `السوق مغلق حالياً (${windowStatus.label}). ارفع تقييمك إلى ${career.ovr + 2} OVR قبل الأسبوع 7 لتأتيك عروض أندية الصف الأول مع حفل تقديم جماهيري!`;
    }

    const posLabel = POSITION_LABELS_AR[career.profile.primaryPosition];
    const rival = career.rivals?.[0];
    return `توصية لمركزك (${posLabel}): أضعف مهاراتك حالياً «${weakest[0].key} (${weakest[0].val})» و«${weakest[1].key} (${weakest[1].val})». ركّز على التدريب ثلاثي الأبعاد لرفع جاهزيتك (${career.readiness}% حالياً).${
      rival
        ? ` منافسك المباشر ${rival.name} سجل ${rival.seasonGoals} هدفاً هذا الموسم مقابل ${career.seasonStats?.goals ?? 0} لك — تفوقك في المباريات القادمة سيحسم الجائزة الفردية!`
        : ''
    }`;
  };

  const handleSendGemini = (textToSend?: string) => {
    const q = (textToSend ?? geminiInput).trim();
    if (!q) return;
    const reply = generateGeminiAnswer(q);
    setGeminiMessages((prev) => [...prev, { role: 'user', text: q }, { role: 'bot', text: reply }]);
    if (!textToSend) setGeminiInput('');
  };

  const wallpaperCls = WALLPAPER_STYLES[phoneState.wallpaper ?? 'emerald'].cls;
  const activeRouteMeta = APP_CATALOG.find((a) => a.id === route);

  const cycleWallpaper = () => {
    const keys: Array<NonNullable<PhoneState['wallpaper']>> = ['emerald', 'midnight', 'gold', 'sunset'];
    const curIdx = keys.indexOf(phoneState.wallpaper ?? 'emerald');
    const next = keys[(curIdx + 1) % keys.length];
    onUpdatePhoneState((ps) => ({ ...ps, wallpaper: next }));
    soundFX.playChime();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-2 sm:p-4">
      {/* Realistic Smartphone Chassis */}
      <div
        className={`w-full max-w-[400px] h-[88vh] max-h-[760px] ${wallpaperCls} border-[5px] border-slate-700 rounded-[2.6rem] overflow-hidden shadow-2xl flex flex-col relative`}
      >
        {/* Top Real Status Bar */}
        <div className="px-5 pt-2.5 pb-2 bg-black/35 border-b border-white/10 flex items-center justify-between text-[11px] text-white shrink-0">
          <div className="flex items-center gap-2 font-mono-num font-bold">
            <span>{clockText}</span>
            {(unreadMsgs > 0 || career.pendingSocialDilemma || career.offers.length > 0) && (
              <span className="px-1.5 py-0.5 rounded bg-emerald-500 text-slate-950 text-[9px] font-extrabold">
                {unreadMsgs + (career.pendingSocialDilemma ? 1 : 0) + career.offers.length}
              </span>
            )}
          </div>

          {/* Speaker Notch */}
          <div className="w-20 h-3.5 rounded-full bg-black/90 border border-slate-700/80 flex items-center justify-end px-2">
            <span className="w-1.5 h-1.5 rounded-full bg-slate-700" />
          </div>

          <div className="flex items-center gap-1.5">
            <Signal className="w-3.5 h-3.5 text-emerald-400" />
            <span className="font-mono-num text-[10px]">5G</span>
            <BatteryCharging className="w-4 h-4 text-emerald-400" />
            <span className="font-mono-num text-[10px]">94%</span>
          </div>
        </div>

        {/* Sub-Header when inside an App or Store */}
        {route !== 'lock' && route !== 'home' && (
          <div className="px-4 py-2 bg-black/45 border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setPlayingGmProject(null);
                setActiveVideoId(null);
                setRoute('home');
              }}
              className="min-h-[34px] px-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold text-white flex items-center gap-1"
            >
              <ArrowRight className="w-3.5 h-3.5" />
              الرئيسية
            </button>
            <div className="text-xs font-extrabold text-white truncate">
              {route === 'store' ? 'متجر التطبيقات' : activeRouteMeta?.name}
            </div>
            <button
              type="button"
              onClick={() => {
                onMarkMessagesRead();
                onClose();
              }}
              className="min-w-[34px] min-h-[34px] rounded-lg bg-rose-500/20 hover:bg-rose-500/35 text-rose-200 flex items-center justify-center"
              aria-label="إغلاق الجوال"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* SCREEN CONTENT */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* 1. LOCK SCREEN */}
          {route === 'lock' && (
            <div className="h-full flex flex-col justify-between py-4 text-center">
              <div className="space-y-1.5 pt-2">
                <Lock className="w-5 h-5 text-emerald-400 mx-auto" />
                <div className="text-5xl font-extrabold font-mono-num text-white tracking-tight">
                  {clockText}
                </div>
                <div className="text-xs text-slate-300 font-semibold">
                  الموسم {career.season} · الأسبوع {career.week} · {club.shortName}
                </div>
              </div>

              {/* Lock Screen Notifications Preview */}
              <div className="space-y-2 text-right my-auto">
                {career.pendingSocialDilemma && (
                  <button
                    type="button"
                    onClick={() => {
                      handleInstallAndOpen('instagram');
                    }}
                    className="w-full p-3 rounded-2xl bg-black/55 border border-rose-400/40 text-right space-y-0.5 hover:bg-black/70"
                  >
                    <div className="flex items-center justify-between text-[11px] font-bold text-rose-300">
                      <span>إنستغرام · إشعار عاجل</span>
                      <span>الآن</span>
                    </div>
                    <div className="text-xs font-bold text-white">{career.pendingSocialDilemma.title}</div>
                  </button>
                )}

                {unreadMsgs > 0 && (
                  <button
                    type="button"
                    onClick={() => setRoute('whatsapp')}
                    className="w-full p-3 rounded-2xl bg-black/55 border border-emerald-400/40 text-right space-y-0.5 hover:bg-black/70"
                  >
                    <div className="flex items-center justify-between text-[11px] font-bold text-emerald-300">
                      <span>واتساب · {unreadMsgs} رسائل جديدة</span>
                      <span>الوكيل</span>
                    </div>
                    <div className="text-xs text-slate-200 truncate">
                      {career.agentMessages[0]?.title}
                    </div>
                  </button>
                )}

                {career.offers.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setRoute('whatsapp')}
                    className="w-full p-3 rounded-2xl bg-black/55 border border-amber-400/40 text-right space-y-0.5 hover:bg-black/70"
                  >
                    <div className="text-[11px] font-bold text-amber-300">
                      سوق الانتقالات · {career.offers.length} عروض بانتظارك
                    </div>
                    <div className="text-xs text-slate-200">
                      اضغط لاستعراض العروض والتفاوض
                    </div>
                  </button>
                )}
              </div>

              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => {
                    soundFX.playChime();
                    setRoute('home');
                  }}
                  className="w-full min-h-[48px] py-3 rounded-2xl bg-white/15 hover:bg-white/25 border border-white/25 text-white text-sm font-extrabold flex items-center justify-center gap-2"
                >
                  <Unlock className="w-4 h-4 text-emerald-300" />
                  فتح شاشة الجوال
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="w-full py-2 text-xs text-slate-400 hover:text-white"
                >
                  العودة إلى لوحة المسيرة
                </button>
              </div>
            </div>
          )}

          {/* 2. HOME SCREEN */}
          {route === 'home' && (
            <div className="space-y-5">
              {/* Top Widget */}
              <div className="p-3.5 rounded-2xl bg-black/45 border border-white/15 flex items-center justify-between">
                <div>
                  <div className="text-xs font-extrabold text-white">{career.profile.fullName}</div>
                  <div className="text-[11px] text-emerald-300 font-mono-num">
                    {career.ovr} OVR · ${career.bankBalance.toLocaleString()}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={cycleWallpaper}
                    className="px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-[11px] text-white flex items-center gap-1"
                    title="تغيير الخلفية"
                  >
                    <Palette className="w-3.5 h-3.5 text-amber-300" />
                    الخلفية
                  </button>
                  <button
                    type="button"
                    onClick={() => setRoute('lock')}
                    className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-slate-200"
                    title="قفل الشاشة"
                  >
                    <Lock className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Installed Apps Grid */}
              <div className="grid grid-cols-3 gap-3.5">
                {/* Always visible App Store */}
                <button
                  type="button"
                  onClick={() => setRoute('store')}
                  className="flex flex-col items-center gap-1.5 group"
                >
                  <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-sky-600 to-cyan-400 text-white shadow-lg flex items-center justify-center group-hover:scale-105 transition-transform">
                    <Store className="w-7 h-7" />
                  </div>
                  <span className="text-[11px] font-bold text-white text-center leading-tight">
                    متجر التطبيقات
                  </span>
                </button>

                {APP_CATALOG.filter((app) => installedSet.has(app.id)).map((app) => {
                  const badge =
                    app.id === 'whatsapp' && (unreadMsgs > 0 || career.offers.length > 0)
                      ? unreadMsgs + career.offers.length
                      : app.id === 'instagram' && career.pendingSocialDilemma
                        ? 1
                        : 0;
                  return (
                    <button
                      key={app.id}
                      type="button"
                      onClick={() => setRoute(app.id)}
                      className="flex flex-col items-center gap-1.5 group relative"
                    >
                      <div
                        className={`w-14 h-14 rounded-2xl ${app.accentBg} text-white shadow-lg flex items-center justify-center group-hover:scale-105 transition-transform relative`}
                      >
                        {renderAppIcon(app.id, 'w-7 h-7')}
                        {badge > 0 && (
                          <span className="absolute -top-1.5 -right-1.5 min-w-[20px] h-5 px-1 rounded-full bg-rose-500 text-white text-[10px] font-mono-num font-extrabold flex items-center justify-center border-2 border-[#080d14]">
                            {badge}
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] font-bold text-white text-center leading-tight">
                        {app.name}
                      </span>
                    </button>
                  );
                })}
              </div>

              {installedSet.size < APP_CATALOG.length && (
                <button
                  type="button"
                  onClick={() => setRoute('store')}
                  className="w-full p-3 rounded-2xl bg-sky-600/20 border border-sky-400/35 hover:bg-sky-600/30 text-right flex items-center justify-between gap-2"
                >
                  <div>
                    <div className="text-xs font-extrabold text-sky-200">
                      تطبيقات بانتظارك في المتجر ({APP_CATALOG.length - installedSet.size})
                    </div>
                    <div className="text-[11px] text-slate-300">
                      حمّل إنستغرام، يوتيوب، جمناي، قوقل، الألعاب، وصانع الألعاب!
                    </div>
                  </div>
                  <Store className="w-5 h-5 text-sky-300 shrink-0" />
                </button>
              )}
            </div>
          )}

          {/* 3. APP STORE */}
          {route === 'store' && (
            <div className="space-y-3">
              <div className="p-3 rounded-xl bg-sky-950/50 border border-sky-500/35 text-xs text-sky-200">
                اختر أي تطبيق لتحميله فوراً وتجربته على شاشة جوالك!
              </div>
              {APP_CATALOG.map((app) => {
                const isInstalled = installedSet.has(app.id);
                const isInstalling = installingApp === app.id;
                return (
                  <div
                    key={app.id}
                    className="p-3 rounded-2xl bg-black/50 border border-white/10 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-11 h-11 rounded-xl ${app.accentBg} text-white flex items-center justify-center shrink-0`}
                      >
                        {renderAppIcon(app.id, 'w-5 h-5')}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold text-white truncate">{app.name}</div>
                        <div className="text-[11px] text-slate-400 truncate">{app.subtitle}</div>
                        <div className="text-[10px] font-mono-num text-slate-500">{app.sizeMb}</div>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={isInstalling}
                      onClick={() => handleInstallAndOpen(app.id)}
                      className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-extrabold shrink-0 flex items-center gap-1 ${
                        isInstalled
                          ? 'bg-emerald-600/25 border border-emerald-500/40 text-emerald-300'
                          : 'bg-sky-600 hover:bg-sky-500 text-white'
                      }`}
                    >
                      {isInstalling ? (
                        'جارٍ التثبيت...'
                      ) : isInstalled ? (
                        'فتح'
                      ) : (
                        <>
                          <Download className="w-3.5 h-3.5" />
                          تحميل
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {/* 4. WHATSAPP (AGENT, OFFERS, REPLIES) */}
          {route === 'whatsapp' && (
            <div className="space-y-3">
              {/* Transfer window + quick offers */}
              <div
                className={`p-3 rounded-xl border text-xs ${
                  windowStatus.open
                    ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-200'
                    : 'bg-black/45 border-white/10 text-amber-200'
                }`}
              >
                <div className="font-bold">{windowStatus.label}</div>
              </div>

              {career.offers.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-extrabold text-amber-300">
                    عروض العقود النشطة ({career.offers.length})
                  </div>
                  {career.offers.map((offer) => {
                    const oc = getClubById(offer.clubId);
                    return (
                      <div
                        key={offer.id}
                        className="p-3 rounded-xl bg-black/55 border border-amber-500/35 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <div className="text-xs font-extrabold text-white">{oc.name}</div>
                            <div className="text-[11px] text-slate-400">{oc.leagueName}</div>
                          </div>
                          <span className="text-xs font-mono-num font-bold text-emerald-400">
                            ${offer.weeklySalary.toLocaleString()}/أسبوع
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-300">{offer.reason}</p>
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenOffer(offer.id);
                          }}
                          className="w-full py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold"
                        >
                          دخول التفاوض 3D
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Messages with Quick/Custom Reply */}
              <div className="space-y-2.5">
                {career.agentMessages.map((m) => {
                  const replies = phoneState.whatsappReplies?.[m.id] ?? [];
                  const draft = waReplyDrafts[m.id] ?? '';
                  return (
                    <div
                      key={m.id}
                      className="p-3 rounded-2xl bg-black/55 border border-white/10 space-y-2"
                    >
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-emerald-400 font-bold">{m.sender}</span>
                        <span className="text-slate-500 font-mono-num">
                          م{m.season} أ{m.week}
                        </span>
                      </div>
                      <div className="text-xs font-extrabold text-white">{m.title}</div>
                      <p className="text-xs text-slate-300 leading-relaxed">{m.body}</p>

                      {replies.length > 0 && (
                        <div className="space-y-1 pt-1">
                          {replies.map((r, i) => (
                            <div
                              key={i}
                              className="px-2.5 py-1.5 rounded-xl bg-emerald-700/35 border border-emerald-500/40 text-xs text-emerald-100 text-left"
                            >
                              أنت: {r}
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {['تمام، مستعد للتحدي!', 'ابحث لي عن عرض أقوى'].map((quick) => (
                          <button
                            key={quick}
                            type="button"
                            onClick={() => {
                              soundFX.playChime();
                              onUpdatePhoneState((ps) => ({
                                ...ps,
                                whatsappReplies: {
                                  ...(ps.whatsappReplies ?? {}),
                                  [m.id]: [...((ps.whatsappReplies ?? {})[m.id] ?? []), quick],
                                },
                              }));
                            }}
                            className="px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[10px] text-slate-200"
                          >
                            {quick}
                          </button>
                        ))}
                      </div>

                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          value={draft}
                          onChange={(e) =>
                            setWaReplyDrafts((prev) => ({ ...prev, [m.id]: e.target.value }))
                          }
                          placeholder="اكتب رداً..."
                          className="flex-1 px-2.5 py-1.5 rounded-lg bg-black/50 border border-slate-700 text-xs text-white focus:outline-none focus:border-emerald-500"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (!draft.trim()) return;
                            const txt = draft.trim();
                            onUpdatePhoneState((ps) => ({
                              ...ps,
                              whatsappReplies: {
                                ...(ps.whatsappReplies ?? {}),
                                [m.id]: [...((ps.whatsappReplies ?? {})[m.id] ?? []), txt],
                              },
                            }));
                            setWaReplyDrafts((prev) => ({ ...prev, [m.id]: '' }));
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold"
                        >
                          رد
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* 5. INSTAGRAM (FEED + POSTING + SOCIAL DILEMMA) */}
          {route === 'instagram' && (
            <div className="space-y-3">
              <div className="p-3 rounded-2xl bg-black/50 border border-white/10 flex items-center justify-between">
                <div>
                  <div className="text-[11px] text-slate-400">المتابعون</div>
                  <div className="text-lg font-extrabold font-mono-num text-white">
                    {career.followers.toLocaleString()}
                  </div>
                </div>
                <div className="text-left">
                  <div className="text-[11px] text-slate-400">الشهرة</div>
                  <div className="text-lg font-extrabold font-mono-num text-rose-400">
                    {career.fame}/100
                  </div>
                </div>
              </div>

              {career.pendingSocialDilemma && (
                <div className="p-3.5 rounded-2xl bg-gradient-to-b from-rose-950/60 to-black/70 border border-rose-500/50 space-y-2.5">
                  <div className="text-xs font-extrabold text-rose-300">
                    ⚡ موقف إعلامي منتظر ({career.pendingSocialDilemma.platform})
                  </div>
                  <div className="text-sm font-bold text-white">{career.pendingSocialDilemma.title}</div>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    {career.pendingSocialDilemma.prompt}
                  </p>
                  <div className="space-y-1.5">
                    {career.pendingSocialDilemma.choices.map((ch) => (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() => {
                          soundFX.playChime();
                          onResolveSocialDilemma(ch.id);
                        }}
                        className="w-full p-2.5 rounded-xl bg-black/55 hover:border-rose-400 border border-white/15 text-right space-y-0.5"
                      >
                        <div className="text-xs font-bold text-white">{ch.label}</div>
                        <div className="text-[10px] text-emerald-300">{ch.description}</div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* New Photo Post */}
              <div className="p-3 rounded-2xl bg-black/50 border border-white/10 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                  <Camera className="w-4 h-4 text-rose-400" />
                  نشر صورة جديدة
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: 'match', label: '⚽ من الملعب' },
                      { id: 'trophy', label: '🏆 مع الكأس' },
                      { id: 'car', label: '🏎️ سيارتي' },
                      { id: 'house', label: '🏡 منزلي' },
                    ] as const
                  ).map((tag) => (
                    <button
                      key={tag.id}
                      type="button"
                      onClick={() => setIgTag(tag.id)}
                      className={`px-2 py-1 rounded-lg text-[10px] font-bold border ${
                        igTag === tag.id
                          ? 'bg-rose-600/30 border-rose-400 text-rose-200'
                          : 'bg-black/40 border-slate-700 text-slate-400'
                      }`}
                    >
                      {tag.label}
                    </button>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={igDraft}
                    onChange={(e) => setIgDraft(e.target.value)}
                    placeholder="اكتب تعليقاً للصورة..."
                    className="flex-1 px-2.5 py-2 rounded-xl bg-black/50 border border-slate-700 text-xs text-white focus:outline-none focus:border-rose-500"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!igDraft.trim()) return;
                      onPostSocial(igDraft.trim(), igTag);
                      setIgDraft('');
                    }}
                    className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold"
                  >
                    نشر
                  </button>
                </div>
              </div>

              {/* Feed */}
              {career.socialPosts.map((p) => {
                const liked = Boolean(phoneState.instagramLikes?.[p.id]);
                const comments = phoneState.instagramComments?.[p.id] ?? [];
                const cDraft = igCommentDrafts[p.id] ?? '';
                const tagBadge =
                  p.photoTag === 'car'
                    ? '🏎️ استعراض سيارة فارهة'
                    : p.photoTag === 'house'
                      ? '🏡 من داخل القصر 3D'
                      : p.photoTag === 'trophy'
                        ? '🏆 لحظة تتويج'
                        : '⚽ لقطة من المباراة';
                return (
                  <div
                    key={p.id}
                    className="p-3 rounded-2xl bg-black/55 border border-white/10 space-y-2"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-white">{p.author}</span>
                      <span className="text-[10px] text-slate-400 font-mono-num">{p.handle}</span>
                    </div>
                    <div className="p-3 rounded-xl bg-gradient-to-tr from-slate-900 to-slate-800 border border-white/10 text-center text-xs font-bold text-amber-200">
                      {tagBadge}
                    </div>
                    <p className="text-xs text-slate-200 leading-relaxed">{p.content}</p>
                    <div className="flex items-center justify-between pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          soundFX.playChime();
                          onUpdatePhoneState((ps) => ({
                            ...ps,
                            instagramLikes: {
                              ...(ps.instagramLikes ?? {}),
                              [p.id]: !liked,
                            },
                          }));
                        }}
                        className={`flex items-center gap-1 text-xs font-mono-num ${
                          liked ? 'text-rose-400 font-bold' : 'text-slate-400'
                        }`}
                      >
                        <Heart className={`w-4 h-4 ${liked ? 'fill-rose-500' : ''}`} />
                        {(p.likes + (liked ? 1 : 0)).toLocaleString()}
                      </button>
                      <span className="text-[10px] text-slate-500">م{p.season} أ{p.week}</span>
                    </div>
                    {comments.length > 0 && (
                      <div className="space-y-1">
                        {comments.map((cm, idx) => (
                          <div key={idx} className="text-[11px] text-slate-300 bg-white/5 px-2 py-1 rounded">
                            <strong className="text-sky-300">أنت:</strong> {cm}
                          </div>
                        ))}
                      </div>
                    )}
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={cDraft}
                        onChange={(e) =>
                          setIgCommentDrafts((prev) => ({ ...prev, [p.id]: e.target.value }))
                        }
                        placeholder="أضف تعليقاً..."
                        className="flex-1 px-2 py-1 rounded-lg bg-black/50 border border-slate-700 text-[11px] text-white"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!cDraft.trim()) return;
                          const txt = cDraft.trim();
                          onUpdatePhoneState((ps) => ({
                            ...ps,
                            instagramComments: {
                              ...(ps.instagramComments ?? {}),
                              [p.id]: [...((ps.instagramComments ?? {})[p.id] ?? []), txt],
                            },
                          }));
                          setIgCommentDrafts((prev) => ({ ...prev, [p.id]: '' }));
                        }}
                        className="px-2.5 py-1 rounded-lg bg-white/15 text-white text-[11px] font-bold"
                      >
                        تعليق
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* 6. YOUTUBE */}
          {route === 'youtube' && (
            <div className="space-y-3">
              {activeVideoId && (() => {
                const vid = youtubeVideos.find((v) => v.id === activeVideoId);
                if (!vid) return null;
                return (
                  <div className="p-3.5 rounded-2xl bg-black/80 border border-rose-500/50 space-y-2.5">
                    <div className="h-32 rounded-xl bg-gradient-to-tr from-rose-950 via-slate-900 to-emerald-950 flex flex-col items-center justify-center p-3 text-center border border-white/15">
                      <Play className="w-9 h-9 text-rose-400 mb-1" />
                      <div className="text-xs font-extrabold text-white line-clamp-2">{vid.title}</div>
                      <div className="text-[10px] text-emerald-300 mt-1">قيد التشغيل الآن · {vid.duration}</div>
                    </div>
                    <p className="text-xs text-slate-300">{vid.description}</p>
                    <button
                      type="button"
                      onClick={() => setActiveVideoId(null)}
                      className="w-full py-1.5 rounded-lg bg-slate-800 text-xs text-slate-200 font-bold"
                    >
                      إغلاق المشغل
                    </button>
                  </div>
                );
              })()}

              {youtubeVideos.map((v) => {
                const watched = (phoneState.watchedVideoIds ?? []).includes(v.id);
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => {
                      setActiveVideoId(v.id);
                      soundFX.playChime();
                      if (!watched) {
                        onUpdatePhoneState((ps) => ({
                          ...ps,
                          watchedVideoIds: [...(ps.watchedVideoIds ?? []), v.id],
                        }));
                        onWatchVideoReward?.(v.id);
                      }
                    }}
                    className="w-full p-3 rounded-2xl bg-black/55 border border-white/10 hover:border-rose-500/45 text-right space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="text-xs font-extrabold text-white">{v.title}</div>
                      <span className="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[10px] font-mono-num shrink-0">
                        {v.duration}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                      <span>{v.channel}</span>
                      <span>{v.views}</span>
                    </div>
                    {watched && (
                      <div className="text-[10px] text-emerald-400 font-bold">
                        ✓ تمت المشاهدة (+معنويات)
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {/* 7. MINI-GAME */}
          {route === 'minigame' && (
            <div className="space-y-3">
              <div className="p-3 rounded-2xl bg-black/55 border border-white/10 flex items-center justify-between text-xs">
                <div>
                  <span className="text-slate-400">النقاط: </span>
                  <strong className="font-mono-num text-emerald-400 text-base">{mgScore}</strong>
                </div>
                <div>
                  <span className="text-slate-400">الوقت: </span>
                  <strong className="font-mono-num text-amber-400">{mgTimeLeft}ث</strong>
                </div>
                <div>
                  <span className="text-slate-400">الأعلى: </span>
                  <strong className="font-mono-num text-sky-400">
                    {phoneState.miniGameHighScore ?? 0}
                  </strong>
                </div>
              </div>

              <div className="relative h-64 rounded-2xl bg-gradient-to-b from-emerald-950 to-slate-950 border-2 border-emerald-500/40 overflow-hidden">
                {mgRunning ? (
                  <button
                    type="button"
                    onClick={() => {
                      soundFX.playKick();
                      setMgScore((s) => s + 1);
                      setMgTargetPos({
                        x: 15 + Math.round(Math.random() * 70),
                        y: 18 + Math.round(Math.random() * 64),
                      });
                    }}
                    style={{ left: `${mgTargetPos.x}%`, top: `${mgTargetPos.y}%` }}
                    className="absolute -translate-x-1/2 -translate-y-1/2 w-12 h-12 rounded-full bg-amber-400 text-slate-950 font-extrabold text-xl shadow-lg border-2 border-white flex items-center justify-center active:scale-90 transition-transform"
                  >
                    ⚽
                  </button>
                ) : (
                  <div className="h-full flex flex-col items-center justify-center p-4 text-center space-y-3">
                    <Gamepad2 className="w-10 h-10 text-indigo-400" />
                    <div className="text-sm font-extrabold text-white">تحدي المرمى السريع</div>
                    <p className="text-xs text-slate-300">
                      اضغط على الكرة أكبر عدد ممكن خلال 20 ثانية لتحطيم الرقم القياسي!
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setMgScore(0);
                        setMgTimeLeft(20);
                        setMgRunning(true);
                      }}
                      className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold"
                    >
                      ابدأ التحدي الآن
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 8. GEMINI SMART ADVISOR */}
          {route === 'gemini' && (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-1.5">
                {[
                  'كيف أرفع تقييمي بسرعة؟',
                  'ما أفضل استثمار عقاري لرصيدي؟',
                  'متى أطلب عرض انتقال أكبر؟',
                ].map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => handleSendGemini(chip)}
                    className="px-2.5 py-1 rounded-xl bg-sky-600/25 border border-sky-400/40 text-[11px] font-bold text-sky-200 hover:bg-sky-600/40"
                  >
                    {chip}
                  </button>
                ))}
              </div>

              <div className="space-y-2 max-h-64 overflow-y-auto p-2.5 rounded-2xl bg-black/55 border border-white/10">
                {geminiMessages.map((msg, idx) => (
                  <div
                    key={idx}
                    className={`p-2.5 rounded-xl text-xs leading-relaxed ${
                      msg.role === 'user'
                        ? 'bg-emerald-600/30 border border-emerald-500/40 text-emerald-100 mr-6'
                        : 'bg-sky-950/65 border border-sky-500/35 text-slate-100 ml-4'
                    }`}
                  >
                    <div className="text-[10px] font-bold opacity-75 mb-0.5">
                      {msg.role === 'user' ? 'أنت' : 'جمناي الذكي'}
                    </div>
                    {msg.text}
                  </div>
                ))}
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={geminiInput}
                  onChange={(e) => setGeminiInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSendGemini();
                  }}
                  placeholder="اسأل عن التدريب، الانتقالات، أو المال..."
                  className="flex-1 px-3 py-2 rounded-xl bg-black/55 border border-slate-700 text-xs text-white focus:outline-none focus:border-sky-400"
                />
                <button
                  type="button"
                  onClick={() => handleSendGemini()}
                  className="px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold"
                >
                  إرسال
                </button>
              </div>
            </div>
          )}

          {/* 9. GOOGLE SEARCH */}
          {route === 'google' && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 px-3 py-2 rounded-2xl bg-black/60 border border-sky-500/40">
                <Search className="w-4 h-4 text-sky-400 shrink-0" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="ابحث عن نادٍ، منافس، مطعم، سيارة، أو عقار..."
                  className="flex-1 bg-transparent text-xs text-white focus:outline-none"
                />
              </div>

              {googleResults.rivalsMatched.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold text-amber-300">المنافسون في الدوري</div>
                  {googleResults.rivalsMatched.map((r) => (
                    <div
                      key={r.id}
                      className="p-2.5 rounded-xl bg-black/50 border border-white/10 flex items-center justify-between text-xs"
                    >
                      <div>
                        <div className="font-bold text-white">{r.name}</div>
                        <div className="text-[10px] text-slate-400">{getClubById(r.clubId).name}</div>
                      </div>
                      <span className="font-mono-num text-emerald-400 font-bold">
                        {r.ovr} OVR · {r.seasonGoals} هدف
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <div className="space-y-1.5">
                <div className="text-[11px] font-bold text-sky-300">أندية عالمية</div>
                {googleResults.clubsMatched.map((c) => (
                  <div
                    key={c.id}
                    className="p-2.5 rounded-xl bg-black/50 border border-white/10 flex items-center justify-between text-xs"
                  >
                    <div>
                      <div className="font-bold text-white">{c.name}</div>
                      <div className="text-[10px] text-slate-400">{c.leagueName}</div>
                    </div>
                    <span className="font-mono-num text-amber-300 font-bold">قوة {c.ovr}</span>
                  </div>
                ))}
              </div>

              <div className="space-y-1.5">
                <div className="text-[11px] font-bold text-emerald-300">العقارات والسيارات والمشاريع</div>
                {googleResults.assetsMatched.map((a, idx) => (
                  <div
                    key={idx}
                    className="p-2.5 rounded-xl bg-black/50 border border-white/10 flex items-center justify-between text-xs"
                  >
                    <div>
                      <div className="font-bold text-white">{a.name}</div>
                      <div className="text-[10px] text-slate-400">{a.tag}</div>
                    </div>
                    <span className="font-mono-num text-emerald-400 font-bold">
                      ${a.price.toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 10. GAME MAKER */}
          {route === 'gamemaker' && (
            <div className="space-y-3">
              {playingGmProject ? (
                <div className="space-y-3">
                  <div className="p-3 rounded-xl bg-black/60 border border-white/15 flex items-center justify-between text-xs">
                    <span className="font-bold text-white">{playingGmProject.title}</span>
                    <span className="font-mono-num text-amber-300">
                      نقاط: {gmPlayScore}/{playingGmProject.goalPoints} · {gmPlaySecs}ث
                    </span>
                  </div>
                  <div
                    className="relative h-60 rounded-2xl border-2 overflow-hidden bg-slate-950"
                    style={{ borderColor: playingGmProject.color }}
                  >
                    {gmPlaySecs > 0 ? (
                      <button
                        type="button"
                        onClick={() => {
                          soundFX.playChime();
                          setGmPlayScore((s) => s + 1);
                          setGmTargetCoords({
                            x: 15 + Math.round(Math.random() * 70),
                            y: 16 + Math.round(Math.random() * 68),
                          });
                        }}
                        style={{
                          left: `${gmTargetCoords.x}%`,
                          top: `${gmTargetCoords.y}%`,
                          backgroundColor: playingGmProject.color,
                        }}
                        className="absolute -translate-x-1/2 -translate-y-1/2 w-11 h-11 rounded-xl text-white font-extrabold text-lg shadow-lg border-2 border-white flex items-center justify-center"
                      >
                        ★
                      </button>
                    ) : (
                      <div className="h-full flex flex-col items-center justify-center p-4 text-center space-y-2">
                        <Award className="w-8 h-8 text-amber-400" />
                        <div className="text-sm font-extrabold text-white">
                          {gmPlayScore >= playingGmProject.goalPoints
                            ? '🎉 فزت في لعبتك المصممة!'
                            : 'انتهى الوقت!'}
                        </div>
                        <div className="text-xs text-slate-300 font-mono-num">
                          النتيجة: {gmPlayScore} نقطة
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setGmPlayScore(0);
                            setGmPlaySecs(15);
                          }}
                          className="px-4 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold"
                        >
                          إعادة اللعب
                        </button>
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setPlayingGmProject(null)}
                    className="w-full py-2 rounded-xl bg-slate-800 text-xs font-bold text-slate-200"
                  >
                    العودة لاستوديو صانع الألعاب
                  </button>
                </div>
              ) : (
                <>
                  <div className="p-3 rounded-2xl bg-black/55 border border-violet-500/35 space-y-2.5">
                    <div className="text-xs font-extrabold text-violet-300 flex items-center gap-1.5">
                      <Plus className="w-4 h-4" />
                      صمّم لعبة جديدة واحفظها
                    </div>
                    <input
                      type="text"
                      value={gmTitle}
                      onChange={(e) => setGmTitle(e.target.value)}
                      placeholder="اسم اللعبة (مثال: هداف الأسطورة)"
                      className="w-full px-3 py-2 rounded-xl bg-black/50 border border-slate-700 text-xs text-white"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={gmGenre}
                        onChange={(e) => setGmGenre(e.target.value as GameMakerProject['genre'])}
                        className="px-2 py-1.5 rounded-lg bg-black/60 border border-slate-700 text-[11px] text-white"
                      >
                        <option value="كرة قدم أركيد">كرة قدم أركيد</option>
                        <option value="تحدي المرمى">تحدي المرمى</option>
                        <option value="التقاط النجوم">التقاط النجوم</option>
                        <option value="مغامرة بطل">مغامرة بطل</option>
                      </select>
                      <input
                        type="color"
                        value={gmColor}
                        onChange={(e) => setGmColor(e.target.value)}
                        className="w-full h-8 rounded-lg bg-black/60 border border-slate-700 cursor-pointer"
                      />
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-[11px]">
                      <label className="space-y-1">
                        <span className="text-slate-400">السرعة: {gmSpeed}</span>
                        <input
                          type="range"
                          min={1}
                          max={10}
                          value={gmSpeed}
                          onChange={(e) => setGmSpeed(Number(e.target.value))}
                          className="w-full accent-violet-500"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-slate-400">الصعوبة: {gmDiff}</span>
                        <input
                          type="range"
                          min={1}
                          max={5}
                          value={gmDiff}
                          onChange={(e) => setGmDiff(Number(e.target.value))}
                          className="w-full accent-violet-500"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-slate-400">الهدف: {gmGoalPoints}</span>
                        <input
                          type="range"
                          min={5}
                          max={30}
                          value={gmGoalPoints}
                          onChange={(e) => setGmGoalPoints(Number(e.target.value))}
                          className="w-full accent-violet-500"
                        />
                      </label>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const title = gmTitle.trim() || `مشروع ${gmGenre}`;
                        const proj: GameMakerProject = {
                          id: `gm_${Date.now()}`,
                          title,
                          genre: gmGenre,
                          speed: gmSpeed,
                          difficulty: gmDiff,
                          color: gmColor,
                          goalPoints: gmGoalPoints,
                          createdAt: new Date().toISOString(),
                          plays: 0,
                          highScore: 0,
                        };
                        soundFX.playChime();
                        onUpdatePhoneState((ps) => ({
                          ...ps,
                          gameMakerProjects: [proj, ...(ps.gameMakerProjects ?? [])],
                        }));
                        setGmTitle('');
                      }}
                      className="w-full py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-extrabold"
                    >
                      حفظ وتوليد اللعبة
                    </button>
                  </div>

                  {(phoneState.gameMakerProjects ?? []).length > 0 && (
                    <div className="space-y-2">
                      <div className="text-xs font-bold text-slate-300">ألعابي المصممة</div>
                      {(phoneState.gameMakerProjects ?? []).map((proj) => (
                        <div
                          key={proj.id}
                          className="p-3 rounded-xl bg-black/50 border border-white/10 flex items-center justify-between gap-2"
                        >
                          <div>
                            <div className="text-xs font-extrabold text-white">{proj.title}</div>
                            <div className="text-[10px] text-slate-400 font-mono-num">
                              {proj.genre} · أعلى نتيجة: {proj.highScore} · مرات اللعب: {proj.plays}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setGmPlayScore(0);
                              setGmPlaySecs(15);
                              setPlayingGmProject(proj);
                            }}
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold"
                          >
                            تجربة
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* 11. SUGGESTIONS CHAT APP (CONNECTED TO SERVER + ADMIN) */}
          {route === 'suggestions' && (
            <div className="space-y-3">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!sugTitle.trim() || !sugDetails.trim()) return;
                  setSugSubmitting(true);
                  setSugStatusMsg(null);
                  try {
                    const created = await submitSuggestionApi(
                      token,
                      sugCategory,
                      sugTitle.trim(),
                      sugDetails.trim()
                    );
                    setSugItems((prev) => [created, ...prev]);
                    setSugTitle('');
                    setSugDetails('');
                    setSugStatusMsg('تم إرسال اقتراحك لفريق التطوير ويمكنك الدردشة حوله أدناه!');
                  } catch (err) {
                    setSugStatusMsg(err instanceof Error ? err.message : 'تعذر إرسال الاقتراح.');
                  } finally {
                    setSugSubmitting(false);
                  }
                }}
                className="p-3 rounded-2xl bg-black/55 border border-amber-500/35 space-y-2.5"
              >
                <div className="text-xs font-extrabold text-amber-300">
                  اقترح ميزة أو لعبة جديدة وتابع التنفيذ
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSugCategory('game_feature')}
                    className={`py-1.5 rounded-lg text-[11px] font-bold border ${
                      sugCategory === 'game_feature'
                        ? 'bg-emerald-600/25 border-emerald-400 text-emerald-200'
                        : 'bg-black/40 border-slate-700 text-slate-400'
                    }`}
                  >
                    إضافة لنفس اللعبة
                  </button>
                  <button
                    type="button"
                    onClick={() => setSugCategory('new_game')}
                    className={`py-1.5 rounded-lg text-[11px] font-bold border ${
                      sugCategory === 'new_game'
                        ? 'bg-sky-600/25 border-sky-400 text-sky-200'
                        : 'bg-black/40 border-slate-700 text-slate-400'
                    }`}
                  >
                    فكرة لعبة جديدة
                  </button>
                </div>
                <input
                  type="text"
                  required
                  value={sugTitle}
                  onChange={(e) => setSugTitle(e.target.value)}
                  placeholder="عنوان الفكرة..."
                  className="w-full px-2.5 py-2 rounded-lg bg-black/55 border border-slate-700 text-xs text-white"
                />
                <textarea
                  required
                  rows={2}
                  value={sugDetails}
                  onChange={(e) => setSugDetails(e.target.value)}
                  placeholder="اشرح فكرتك بوضوح..."
                  className="w-full px-2.5 py-1.5 rounded-lg bg-black/55 border border-slate-700 text-xs text-white"
                />
                {sugStatusMsg && (
                  <div className="p-2 rounded-lg bg-emerald-950/60 border border-emerald-500/40 text-[11px] text-emerald-200">
                    {sugStatusMsg}
                  </div>
                )}
                <button
                  type="submit"
                  disabled={sugSubmitting}
                  className="w-full py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold flex items-center justify-center gap-1.5"
                >
                  <Send className="w-3.5 h-3.5" />
                  {sugSubmitting ? 'جارٍ الإرسال...' : 'إرسال الاقتراح'}
                </button>
              </form>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-white">اقتراحاتي والدردشة ({sugItems.length})</span>
                  <button
                    type="button"
                    onClick={() => void loadSuggestions(false)}
                    className="text-sky-400 font-bold text-[11px]"
                  >
                    تحديث
                  </button>
                </div>

                {sugLoading ? (
                  <div className="text-center text-xs text-slate-400 py-4">جارٍ التحميل...</div>
                ) : sugItems.length === 0 ? (
                  <div className="text-center text-xs text-slate-400 py-4 bg-black/40 rounded-xl">
                    لا توجد اقتراحات مرسلة بعد.
                  </div>
                ) : (
                  sugItems.map((item) => {
                    const msgs = item.messages ?? [];
                    const draft = sugChatDrafts[item.id] ?? '';
                    return (
                      <div
                        key={item.id}
                        className="p-3 rounded-2xl bg-black/55 border border-white/10 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="text-xs font-extrabold text-white">{item.title}</div>
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-800 text-amber-300 shrink-0 flex items-center gap-1">
                            {item.status === 'implemented' ? (
                              <>
                                <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                                نُفذت
                              </>
                            ) : item.status === 'in_progress' ? (
                              <>
                                <Hammer className="w-3 h-3 text-sky-400" />
                                قيد الإنشاء
                              </>
                            ) : item.status === 'rejected' ? (
                              <>
                                <XCircle className="w-3 h-3 text-rose-400" />
                                مرفوضة
                              </>
                            ) : (
                              <>
                                <Clock className="w-3 h-3 text-amber-400" />
                                مراجعة
                              </>
                            )}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-300">{item.details}</p>

                        {msgs.length > 0 && (
                          <div className="space-y-1 max-h-36 overflow-y-auto p-2 rounded-xl bg-black/50 border border-white/10">
                            {msgs.map((msg) => (
                              <div
                                key={msg.id}
                                className={`p-1.5 rounded-lg text-[11px] ${
                                  msg.senderRole === 'admin'
                                    ? 'bg-amber-500/15 text-amber-100'
                                    : 'bg-emerald-600/20 text-emerald-100 text-left'
                                }`}
                              >
                                <strong>{msg.senderRole === 'admin' ? 'إدارة اللعبة: ' : 'أنت: '}</strong>
                                {msg.text}
                              </div>
                            ))}
                          </div>
                        )}

                        <form
                          onSubmit={async (e) => {
                            e.preventDefault();
                            if (!draft.trim()) return;
                            setSugSendingId(item.id);
                            try {
                              const updated = await sendSuggestionMessageApi(
                                token,
                                item.id,
                                draft.trim()
                              );
                              setSugItems((prev) =>
                                prev.map((it) => (it.id === item.id ? updated : it))
                              );
                              setSugChatDrafts((prev) => ({ ...prev, [item.id]: '' }));
                            } finally {
                              setSugSendingId(null);
                            }
                          }}
                          className="flex gap-1.5"
                        >
                          <input
                            type="text"
                            value={draft}
                            onChange={(e) =>
                              setSugChatDrafts((prev) => ({ ...prev, [item.id]: e.target.value }))
                            }
                            placeholder="رد في المحادثة..."
                            className="flex-1 px-2.5 py-1.5 rounded-lg bg-black/60 border border-slate-700 text-[11px] text-white"
                          />
                          <button
                            type="submit"
                            disabled={sugSendingId === item.id || !draft.trim()}
                            className="px-2.5 py-1.5 rounded-lg bg-sky-600 text-white text-[11px] font-bold disabled:opacity-45"
                          >
                            إرسال
                          </button>
                        </form>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* 12. BANK / WALLET */}
          {route === 'bank' && (
            <div className="space-y-3">
              <div className="p-4 rounded-2xl bg-black/55 border border-emerald-500/35">
                <div className="text-xs text-slate-400">الرصيد البنكي المتاح</div>
                <div className="text-2xl font-extrabold font-mono-num text-emerald-400 mt-1">
                  ${career.bankBalance.toLocaleString()}
                </div>
              </div>
              <div className="p-3.5 rounded-2xl bg-black/55 border border-white/10 space-y-2.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-400">القيمة السوقية للاعب</span>
                  <span className="font-mono-num font-bold text-amber-300">
                    ${mv.toLocaleString()}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">راتبك مع {club.shortName}</span>
                  <span className="font-mono-num text-white">
                    ${career.contract.weeklySalary.toLocaleString()}/أسبوع
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">عوائد الرعاية والعقارات والمشاريع</span>
                  <span className="font-mono-num text-emerald-400">
                    +${passive.toLocaleString()}/أسبوع
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">مكافأة الهدف الواحد</span>
                  <span className="font-mono-num text-amber-400">
                    ${career.contract.goalBonus.toLocaleString()}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Bottom Home Gesture Bar */}
        <div className="px-6 py-2.5 bg-black/55 border-t border-white/10 flex items-center justify-around shrink-0">
          <button
            type="button"
            onClick={() => {
              setPlayingGmProject(null);
              setActiveVideoId(null);
              setRoute('home');
            }}
            className="p-1.5 rounded-full text-slate-300 hover:text-white"
            aria-label="الشاشة الرئيسية"
          >
            <Home className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => setRoute(route === 'lock' ? 'home' : 'home')}
            className="w-24 h-1.5 rounded-full bg-white/40 hover:bg-white/70"
            aria-label="شريط النظام"
          />
          <button
            type="button"
            onClick={() => setRoute('store')}
            className="p-1.5 rounded-full text-slate-300 hover:text-white"
            aria-label="المتجر"
          >
            <Store className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>
  );
}
