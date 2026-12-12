import { useEffect, useState } from 'react';
import {
  Award,
  Briefcase,
  Calendar,
  Car,
  Home,
  Lightbulb,
  Menu,
  Smartphone,
  Swords,
  TrendingUp,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { LAND_BUILD_OPTIONS, POSITION_LABELS_AR } from '../data/clubs';
import {
  computeMarketValue,
  getClubById,
  getCurrentFixture,
  getNationalMatchInfo,
  getPrivateTrainingBonus,
  getWeeklyPassiveIncome,
  isTransferWindowOpen,
} from '../engine/careerLogic';
import { tryUnlockOrientation } from '../engine/deviceControl';
import {
  CareerState,
  LandBuildType,
  TrainingDrillType,
  WeatherCondition,
} from '../types/career';
import { ControlSettingsButton, DeviceSwitcherCompact } from './DeviceControlSelector';
import type { PhoneScreenRoute } from './PhoneModal';

interface CareerHubViewProps {
  token: string;
  career: CareerState;
  muted: boolean;
  onToggleMute: () => void;
  onStartTraining: (drill: TrainingDrillType) => void;
  onStartMatch: (isNationalTeam?: boolean, isManagerMode?: boolean) => void;
  nextWeather: WeatherCondition;
  onChangeWeather: (w: WeatherCondition) => void;
  onOpenCeremonyOrPress: () => void;
  onOpenSeasonAwards: () => void;
  onOpenHouse3D: () => void;
  onOpenPhone: (route?: PhoneScreenRoute) => void;
  onOpenOffer: (offerId: string) => void;
  onRenewContract: () => void;
  onRespondRivalQuote: (rivalId: string, tone: 'respect' | 'challenge') => void;
  onResolveSocialDilemma: (choiceId: 'humble' | 'bold' | 'viral') => void;
  onResolveBusinessEvent: (optionId: 'invest' | 'safe' | 'promo') => void;
  onMentorChild: (childId: string, focus: 'technique' | 'mentality' | 'academy') => void;
  onSignSponsor: (sponsorId: string) => void;
  onShootAd: (sponsorId: string) => void;
  onBuyCar: (carId: string) => void;
  onBuyProperty: (propId: string) => void;
  onBuildOnLand: (propId: string, buildType: Exclude<LandBuildType, 'none'>) => void;
  onSetActiveHouse: (propId: string) => void;
  onRetireChoose: (mode: 'manager' | 'retired_life') => void;
  onAdvanceRetiredWeek: () => void;
  onUpdateManagerSettings: (
    formation: '4-3-3' | '4-2-3-1' | '3-5-2' | '4-4-2',
    mentality: 'defensive' | 'balanced' | 'attacking' | 'gegenpress'
  ) => void;
  onManagerSignPlayer: (player: { name: string; pos: 'ST' | 'CM' | 'CB'; ovr: number; price: number }) => void;
  accountName: string;
  savedCareersCount: number;
  maxCareers: number;
  onOpenCareersManager: () => void;
  onNewCareer: () => void;
  onOpenOnlineCareer: () => void;
}

type HubTab = 'overview' | 'seasons' | 'transfers' | 'realestate' | 'lifestyle' | 'family';

export default function CareerHubView(props: CareerHubViewProps) {
  const { career } = props;
  const [tab, setTab] = useState<HubTab>('overview');
  const [retireModal, setRetireModal] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [deadlineClock, setDeadlineClock] = useState(118);

  useEffect(() => {
    tryUnlockOrientation();
  }, []);

  const club = getClubById(career.contract.clubId);
  const currentFixture = getCurrentFixture(career);
  const nextOpponent = getClubById(currentFixture.opponentId);
  const natInfo = getNationalMatchInfo(career);
  const windowStatus = isTransferWindowOpen(career.week, career.contract.yearsRemaining);
  const passiveIncome = getWeeklyPassiveIncome(career);
  const privateBonus = getPrivateTrainingBonus(career);
  const unreadMsgs = career.agentMessages.filter((m) => !m.read).length;
  const sortedStandings = [...career.standings].sort(
    (a, b) => b.points - a.points || b.gf - b.ga - (a.gf - a.ga)
  );

  const marketValue =
    career.marketValue ??
    computeMarketValue({
      ovr: career.ovr,
      profile: career.profile,
      fame: career.fame,
      trophiesCount: career.trophies.length,
      ballonDorsWon: career.ballonDorsWon,
      seasonGoals: career.seasonStats?.goals ?? 0,
    });

  const seasonStats = career.seasonStats ?? {
    season: career.season,
    matches: 0,
    goals: 0,
    assists: 0,
    ratingSum: 0,
    cleanSheets: 0,
    yellowCards: 0,
    cupStage: 'quarter' as const,
    continentalStage: club.tier <= 2 ? ('group' as const) : ('none' as const),
  };

  const seasonAvgRating =
    seasonStats.matches > 0 ? (seasonStats.ratingSum / seasonStats.matches).toFixed(2) : career.avgRating.toFixed(2);

  const primaryRival =
    (career.rivals ?? []).find((r) => r.clubId === nextOpponent.id) ?? career.rivals?.[0] ?? null;

  useEffect(() => {
    if (!windowStatus.isDeadlineDay) return;
    const t = window.setInterval(() => {
      setDeadlineClock((s) => (s > 15 ? s - 1 : 15));
    }, 1000);
    return () => window.clearInterval(t);
  }, [windowStatus.isDeadlineDay]);

  const transferTargets = [
    { name: 'فيكتور سيلفا', pos: 'ST' as const, ovr: 82, price: 3200000 },
    { name: 'طارق المالكي', pos: 'CM' as const, ovr: 79, price: 2100000 },
    { name: 'لوكاس ماركيز', pos: 'CB' as const, ovr: 81, price: 2600000 },
  ];

  const navTabs: Array<{ id: HubTab; label: string }> = [
    { id: 'overview', label: career.phase === 'manager' ? 'الإدارة الفنية' : 'الملعب والمباريات' },
    { id: 'seasons', label: 'المواسم والجوائز' },
    { id: 'transfers', label: `المفاوضات (${career.offers.length})` },
    { id: 'realestate', label: 'الاستثمار والعقارات' },
    { id: 'lifestyle', label: 'الرعاية والسيارات' },
    { id: 'family', label: 'العائلة والصحافة' },
  ];

  const phoneNotificationsCount =
    unreadMsgs + (career.pendingSocialDilemma ? 1 : 0) + (career.offers.length > 0 ? 1 : 0);

  return (
    <div className="min-h-screen bg-[#080d14] text-slate-100 flex flex-col">
      {/* Clean Compact Top Bar */}
      <header className="px-4 sm:px-6 py-3 border-b border-slate-800/90 bg-[#0a101a] flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <span className="text-base sm:text-lg font-extrabold font-display text-white whitespace-nowrap shrink-0">
            مسيرة أسطورة 3D
          </span>
          <span className="hidden 2xl:inline text-xs text-slate-400 truncate">
            {career.profile.fullName} · {club.shortName} · م{career.season} أ{career.week}
          </span>
        </div>

        {/* Desktop 6-Section Navigation */}
        <nav className="hidden xl:flex items-center gap-4 text-xs font-medium">
          {navTabs.map((item) => (
            <button
              key={item.id}
              onClick={() => setTab(item.id)}
              className={`py-1.5 px-1 whitespace-nowrap shrink-0 border-b-2 transition-colors ${
                tab === item.id
                  ? 'border-emerald-400 text-white font-bold'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        {/* Desktop Quick Actions */}
        <div className="hidden lg:flex items-center gap-1.5 shrink-0">
          <DeviceSwitcherCompact compact />
          <ControlSettingsButton compact />
          <button
            type="button"
            onClick={() => props.onOpenPhone('lock')}
            className="px-3 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold whitespace-nowrap flex items-center gap-1.5"
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span>الجوال {phoneNotificationsCount > 0 ? `(${phoneNotificationsCount})` : ''}</span>
          </button>
          <button
            type="button"
            onClick={props.onOpenHouse3D}
            className="px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold whitespace-nowrap flex items-center gap-1.5"
          >
            <Home className="w-3.5 h-3.5" />
            <span>المنزل 3D</span>
          </button>
          <button
            type="button"
            onClick={() => props.onOpenPhone('suggestions')}
            className="px-2.5 py-2 rounded-lg bg-[#0d1522] border border-amber-500/40 text-amber-300 text-xs font-bold whitespace-nowrap flex items-center gap-1"
            title="فتح تطبيق الأفكار والاقتراحات"
          >
            <Lightbulb className="w-3.5 h-3.5" />
            <span>أفكار</span>
          </button>
          <button
            type="button"
            onClick={props.onOpenOnlineCareer}
            className="px-2.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold whitespace-nowrap"
          >
            أونلاين
          </button>
          <button
            type="button"
            onClick={props.onOpenCareersManager}
            className="px-2.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 whitespace-nowrap"
          >
            المهن ({props.savedCareersCount}/{props.maxCareers})
          </button>
          <button
            type="button"
            onClick={props.onToggleMute}
            className="px-2 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-300"
          >
            {props.muted ? 'صامت' : 'صوت'}
          </button>
        </div>

        {/* Mobile Compact Bar Actions */}
        <div className="flex lg:hidden items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => props.onOpenPhone('lock')}
            className="min-h-[38px] px-2.5 rounded-lg bg-sky-600 text-white text-xs font-bold flex items-center gap-1"
          >
            <Smartphone className="w-3.5 h-3.5" />
            {phoneNotificationsCount > 0 && (
              <span className="font-mono-num">{phoneNotificationsCount}</span>
            )}
          </button>
          <button
            type="button"
            onClick={props.onOpenHouse3D}
            className="min-h-[38px] px-2.5 rounded-lg bg-emerald-600 text-white text-xs font-bold flex items-center gap-1"
          >
            <Home className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="min-w-[40px] min-h-[38px] px-2.5 rounded-lg bg-slate-800 border border-slate-700 text-white flex items-center justify-center gap-1 text-xs font-bold"
            aria-label="القائمة"
          >
            {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Mobile Collapsible Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden px-4 py-3 border-b border-slate-800 bg-[#0b1320] space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <DeviceSwitcherCompact compact />
            <ControlSettingsButton compact />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                props.onOpenPhone('store');
              }}
              className="min-h-[40px] px-3 py-2 rounded-xl bg-sky-600 text-white text-xs font-bold"
            >
              متجر التطبيقات والجوال
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                props.onOpenHouse3D();
              }}
              className="min-h-[40px] px-3 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold"
            >
              دخول المنزل 3D
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                props.onOpenOnlineCareer();
              }}
              className="min-h-[40px] px-3 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold"
            >
              مهنة أونلاين
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                props.onOpenPhone('suggestions');
              }}
              className="min-h-[40px] px-3 py-2 rounded-xl bg-amber-600/20 border border-amber-500/40 text-amber-300 text-xs font-bold"
            >
              صندوق الأفكار بالهاتف
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                props.onOpenCareersManager();
              }}
              className="min-h-[40px] px-3 py-2 rounded-xl bg-slate-800 text-slate-200 text-xs font-bold"
            >
              المهن ({props.savedCareersCount}/{props.maxCareers})
            </button>
            <button
              type="button"
              onClick={props.onToggleMute}
              className="min-h-[40px] px-3 py-2 rounded-xl bg-slate-800 text-slate-200 text-xs font-bold"
            >
              الصوت: {props.muted ? 'صامت' : 'مفعل'}
            </button>
          </div>
        </div>
      )}

      {/* Mobile Scrollable Tab Bar */}
      <div className="xl:hidden flex overflow-x-auto gap-2 px-4 py-2 border-b border-slate-800 bg-[#0b121e]">
        {navTabs.map((item) => (
          <button
            key={item.id}
            onClick={() => setTab(item.id)}
            className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs whitespace-nowrap shrink-0 ${
              tab === item.id ? 'bg-emerald-600 text-white font-bold' : 'bg-slate-900 text-slate-400'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <main className="flex-1 max-w-[1380px] w-full mx-auto px-3.5 sm:px-6 py-4 sm:py-6 space-y-5">
        {/* Pending Ceremonies / Season Awards / Press Conference Banners */}
        {(career.pendingSeasonAwards || career.pendingBallonDor || career.pendingPressEvent) && (
          <section className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {career.pendingSeasonAwards && (
              <div className="p-4 rounded-2xl bg-gradient-to-l from-emerald-950/60 to-[#0d1522] border border-emerald-500/50 flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-extrabold text-emerald-400">
                    🏆 حفل ختام الموسم {career.pendingSeasonAwards.season}
                  </div>
                  <div className="text-sm font-bold text-white mt-0.5">
                    توزيع الجوائز الفردية والألقاب الجماعية جاهز!
                  </div>
                </div>
                <button
                  type="button"
                  onClick={props.onOpenSeasonAwards}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold whitespace-nowrap"
                >
                  استلام الجوائز
                </button>
              </div>
            )}

            {(career.pendingBallonDor || career.pendingPressEvent) && (
              <div className="p-4 rounded-2xl bg-gradient-to-l from-amber-950/60 to-[#0d1522] border border-amber-500/50 flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-extrabold text-amber-400">
                    {career.pendingBallonDor ? '🏆 حفل الكرة الذهبية!' : '🎙️ مقابلة صحفية سريعة'}
                  </div>
                  <div className="text-sm font-bold text-white mt-0.5">
                    {career.pendingBallonDor
                      ? `ترشيحك الرسمي لموسم ${career.pendingBallonDor.season} أمام الإعلام والرعاة`
                      : career.pendingPressEvent?.headline}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={props.onOpenCeremonyOrPress}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold whitespace-nowrap"
                >
                  {career.pendingBallonDor ? 'حضور الحفل' : 'الرد على الصحافة'}
                </button>
              </div>
            )}
          </section>
        )}

        {/* Clear Organized Player Status Bar */}
        <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 sm:gap-3">
          <div className="p-3.5 rounded-xl bg-[#0d1522] border border-slate-800">
            <div className="text-[11px] text-slate-400">التقييم والقيمة</div>
            <div className="text-xl font-extrabold font-mono-num text-emerald-400 mt-0.5">
              {career.phase === 'active'
                ? `${career.ovr} OVR`
                : career.phase === 'manager'
                  ? 'مدير فني'
                  : 'معتزل'}
            </div>
            <div className="text-[10px] font-mono-num text-amber-300">
              ${(marketValue / 1000000).toFixed(2)}M القيمة السوقية
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-[#0d1522] border border-slate-800">
            <div className="text-[11px] text-slate-400">الطاقة والجاهزية</div>
            <div className="text-lg font-extrabold font-mono-num text-sky-400 mt-0.5">
              {career.fitness}% · {career.readiness}%
            </div>
            <div className="mt-1.5 h-1.5 bg-slate-800 rounded-full overflow-hidden">
              <div className="h-full bg-sky-500" style={{ width: `${career.fitness}%` }} />
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-[#0d1522] border border-slate-800">
            <div className="text-[11px] text-slate-400">الرصيد البنكي</div>
            <div className="text-lg font-extrabold font-mono-num text-amber-400 mt-0.5">
              ${career.bankBalance.toLocaleString()}
            </div>
            <div className="text-[10px] text-emerald-400 font-mono-num">
              +${(career.phase === 'active' ? career.contract.weeklySalary + passiveIncome : passiveIncome).toLocaleString()}/أسبوع
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-[#0d1522] border border-slate-800">
            <div className="text-[11px] text-slate-400">الموسم والبطولة</div>
            <div className="text-base font-extrabold font-mono-num text-white mt-0.5">
              موسم {career.season} · أسبوع {career.week}/14
            </div>
            <div className="text-[11px] text-emerald-300 truncate">
              {currentFixture.competitionLabel}
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-[#0d1522] border border-slate-800">
            <div className="text-[11px] text-slate-400">أرقام الموسم الحالي</div>
            <div className="text-lg font-extrabold font-mono-num text-white mt-0.5">
              {seasonStats.goals} هدف · {seasonStats.assists} أسيست
            </div>
            <div className="text-[10px] text-slate-400 font-mono-num">
              تقييم {seasonAvgRating} ({seasonStats.matches} مباراة)
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-[#0d1522] border border-slate-800">
            <div className="text-[11px] text-slate-400">العلاقات والشهرة</div>
            <div className="text-base font-extrabold font-mono-num text-white mt-0.5">
              مدرب {career.managerTrust}% · صحافة {career.pressMood ?? 65}%
            </div>
            <div className="text-[10px] text-sky-400 font-mono-num">
              جمهور {career.dressingRoomMorale}% · شهرة {career.fame}/100
            </div>
          </div>
        </section>

        {/* TAB 1: OVERVIEW (MATCH, TRAINING, RIVAL, STANDINGS) */}
        {tab === 'overview' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-8 space-y-5">
              {career.phase === 'active' && (
                <>
                  {/* Next Match Card */}
                  <div className="p-5 sm:p-6 rounded-2xl bg-[#0d1522] border border-slate-800 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <div className="text-xs text-emerald-400 font-bold">
                          {currentFixture.isKnockout ? '🔥 مواجهة إقصائية · ' : 'الجولة القادمة · '}
                          {currentFixture.competitionLabel}
                        </div>
                        <h2 className="text-xl sm:text-2xl font-extrabold text-white mt-1">
                          {club.name} × {nextOpponent.name}
                        </h2>
                        <div className="text-xs text-slate-400 mt-1">
                          الملعب: {club.stadiumName} · قوة الخصم: {nextOpponent.ovr} · الصعوبة:{' '}
                          {career.difficulty === 'easy'
                            ? 'سهل'
                            : career.difficulty === 'medium'
                              ? 'متوسط'
                              : 'صعب'}
                        </div>
                      </div>

                      <div className="flex flex-col sm:flex-row flex-wrap gap-2 w-full sm:w-auto">
                        <button
                          onClick={() => props.onStartMatch(false, false)}
                          className="min-h-[46px] px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-sm"
                        >
                          خوض المباراة 3D الآن
                        </button>
                        {natInfo.available && (
                          <button
                            onClick={() => props.onStartMatch(true, false)}
                            className="min-h-[46px] px-5 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-sm"
                          >
                            {natInfo.stageLabel}: ضد {natInfo.awayTeam.shortName}
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Weather & Lighting Selector */}
                    <div className="p-3 rounded-xl bg-[#080d14] border border-slate-800 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-300">طقس وإضاءة الملعب:</span>
                      <div className="flex flex-wrap gap-1.5">
                        {(
                          [
                            { id: 'clear', label: '☀️ نهاري صافي' },
                            { id: 'night', label: '🌙 ليلي أضواء كاشفة' },
                            { id: 'rain', label: '🌧️ أمطار وانزلاق عشب' },
                          ] as const
                        ).map((w) => (
                          <button
                            key={w.id}
                            type="button"
                            onClick={() => props.onChangeWeather(w.id)}
                            className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-bold border transition-colors ${
                              props.nextWeather === w.id
                                ? 'bg-sky-600/25 border-sky-400 text-sky-200'
                                : 'bg-[#0d1522] border-slate-800 text-slate-400 hover:text-white'
                            }`}
                          >
                            {w.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Rival Comparison Card (Head-to-Head + Media Quotes) */}
                    {primaryRival && (
                      <div className="p-4 rounded-xl bg-gradient-to-l from-rose-950/35 to-[#080d14] border border-rose-500/35 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <Swords className="w-4 h-4 text-rose-400" />
                            <span className="text-xs font-extrabold text-rose-300">
                              منافسك المباشر (العدو اللدود): {primaryRival.name} —{' '}
                              {getClubById(primaryRival.clubId).shortName}
                            </span>
                          </div>
                          <span className="text-[11px] font-mono-num text-amber-300">
                            واجهات مباشرة: فزت {primaryRival.headToHeadWins} · خسرت{' '}
                            {primaryRival.headToHeadLosses}
                          </span>
                        </div>

                        <div className="grid grid-cols-3 gap-2 text-center text-xs">
                          <div className="p-2 rounded-lg bg-[#0d1522] border border-slate-800">
                            <div className="text-[10px] text-slate-400">الأهداف بالموسم</div>
                            <div className="font-mono-num font-extrabold text-white">
                              <span className="text-emerald-400">{seasonStats.goals}</span> ×{' '}
                              <span className="text-rose-400">{primaryRival.seasonGoals}</span>
                            </div>
                          </div>
                          <div className="p-2 rounded-lg bg-[#0d1522] border border-slate-800">
                            <div className="text-[10px] text-slate-400">الصناعة بالموسم</div>
                            <div className="font-mono-num font-extrabold text-white">
                              <span className="text-emerald-400">{seasonStats.assists}</span> ×{' '}
                              <span className="text-rose-400">{primaryRival.seasonAssists}</span>
                            </div>
                          </div>
                          <div className="p-2 rounded-lg bg-[#0d1522] border border-slate-800">
                            <div className="text-[10px] text-slate-400">التقييم / OVR</div>
                            <div className="font-mono-num font-extrabold text-white">
                              <span className="text-emerald-400">{career.ovr}</span> ×{' '}
                              <span className="text-rose-400">{primaryRival.ovr}</span>
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                          <p className="text-slate-300 italic">{primaryRival.latestQuote}</p>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => props.onRespondRivalQuote(primaryRival.id, 'respect')}
                              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-emerald-300 font-bold text-[11px]"
                            >
                              تصريح محترم
                            </button>
                            <button
                              type="button"
                              onClick={() => props.onRespondRivalQuote(primaryRival.id, 'challenge')}
                              className="px-3 py-1.5 rounded-lg bg-rose-600/25 border border-rose-500/45 hover:bg-rose-600/40 text-rose-200 font-bold text-[11px]"
                            >
                              رد بتحدٍ ناري!
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* 3D Pre-Match Training Drills */}
                  <div className="p-5 sm:p-6 rounded-2xl bg-[#0d1522] border border-slate-800 space-y-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="text-lg font-bold text-white">
                          التدريبات الفردية والجماعية (3D)
                        </h3>
                        <p className="text-xs text-slate-400">
                          العب التمرين ثلاثي الأبعاد لرفع الجاهزية وتطوير المهارات
                          {privateBonus > 0 ? ` (+${privateBonus}% مكافأة ملعبك الخاص)` : ''}
                        </p>
                      </div>
                      {career.trainingDoneThisWeek && (
                        <span className="text-xs text-emerald-400 font-semibold">
                          ✓ تم التدريب هذا الأسبوع
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
                      {(
                        [
                          { id: 'shooting', title: 'إنهاء الهجمات', stat: career.attributes.shooting, note: 'استلام وتصويب في الزوايا' },
                          { id: 'passing', title: 'الروندو والتمرير', stat: career.attributes.passing, note: 'تبادل الكرات وتجاوز القاطع' },
                          { id: 'dribbling', title: 'المراوغة والضغط', stat: career.attributes.dribbling, note: 'تجاوز الأقماع والمدافعين' },
                          { id: 'fitness', title: 'اللياقة والسرعة', stat: career.attributes.physical, note: 'سباق التمركز مع الفريق' },
                          { id: 'freekick', title: 'الركلات الحرة', stat: career.attributes.shooting, note: 'تجاوز حائط الصد للشباك' },
                          { id: 'crossing', title: 'العرضيات والهجوم', stat: career.attributes.passing, note: 'صناعة الأهداف للمهاجمين' },
                          { id: 'defending', title: 'الضغط والافتكاك', stat: career.attributes.defending, note: 'مواجهة 1 ضد 1' },
                        ] as const
                      ).map((d) => (
                        <button
                          key={d.id}
                          onClick={() => props.onStartTraining(d.id)}
                          className="p-3.5 rounded-xl bg-[#080d14] border border-slate-800 hover:border-emerald-500 text-right transition-colors space-y-1"
                        >
                          <div className="text-sm font-bold text-white">{d.title}</div>
                          <div className="text-[11px] text-slate-400">{d.note}</div>
                          <div className="text-xs font-mono-num text-emerald-400">
                            المستوى: {d.stat} · بدء 3D
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}

              {career.phase === 'manager' && career.managerState && (
                <div className="p-6 rounded-2xl bg-[#0d1522] border border-slate-800 space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <div className="text-xs text-amber-400 font-semibold">مسيرة ما بعد الاعتزال — المدير الفني</div>
                      <h2 className="text-2xl font-extrabold text-white mt-1">
                        قيادة نادي {getClubById(career.managerState.clubId).name}
                      </h2>
                      <div className="text-xs text-slate-400 mt-1 font-mono-num">
                        سجل التدريب: {career.managerState.wins} فوز · {career.managerState.draws} تعادل ·{' '}
                        {career.managerState.losses} خسارة | ميزانية التعاقدات: $
                        {career.managerState.transferBudget.toLocaleString()}
                      </div>
                    </div>
                    <button
                      onClick={() => props.onStartMatch(false, true)}
                      className="px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-sm"
                    >
                      قيادة المباراة من خط التماس 3D
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-slate-800">
                    <div className="space-y-2">
                      <div className="text-xs text-slate-400">الخطة والتشكيل</div>
                      <div className="flex gap-2">
                        {(['4-3-3', '4-2-3-1', '3-5-2', '4-4-2'] as const).map((f) => (
                          <button
                            key={f}
                            onClick={() =>
                              props.onUpdateManagerSettings(f, career.managerState!.mentality)
                            }
                            className={`px-3 py-2 rounded-lg font-mono-num text-xs font-bold ${
                              career.managerState?.formation === f
                                ? 'bg-emerald-600 text-white'
                                : 'bg-[#080d14] border border-slate-800 text-slate-300'
                            }`}
                          >
                            {f}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="space-y-2">
                      <div className="text-xs text-slate-400">الأسلوب التكتيكي</div>
                      <div className="flex flex-wrap gap-2">
                        {(
                          [
                            { id: 'defensive', label: 'دفاعي' },
                            { id: 'balanced', label: 'متوازن' },
                            { id: 'attacking', label: 'هجومي' },
                            { id: 'gegenpress', label: 'ضغط عالٍ' },
                          ] as const
                        ).map((m) => (
                          <button
                            key={m.id}
                            onClick={() =>
                              props.onUpdateManagerSettings(career.managerState!.formation, m.id)
                            }
                            className={`px-3 py-2 rounded-lg text-xs font-bold ${
                              career.managerState?.mentality === m.id
                                ? 'bg-amber-500 text-slate-950'
                                : 'bg-[#080d14] border border-slate-800 text-slate-300'
                            }`}
                          >
                            {m.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-800 space-y-2">
                    <div className="text-xs font-bold text-white">سوق التعاقدات لتعزيز فريقك</div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      {transferTargets.map((tp) => {
                        const signed = career.managerState?.signedPlayers.some(
                          (s) => s.name === tp.name
                        );
                        return (
                          <div
                            key={tp.name}
                            className="p-3 rounded-xl bg-[#080d14] border border-slate-800 flex items-center justify-between"
                          >
                            <div>
                              <div className="text-xs font-bold text-white">{tp.name}</div>
                              <div className="text-[11px] text-slate-400 font-mono-num">
                                {tp.pos} · {tp.ovr} OVR · ${(tp.price / 1000000).toFixed(1)}M
                              </div>
                            </div>
                            <button
                              disabled={signed || (career.managerState?.transferBudget ?? 0) < tp.price}
                              onClick={() => props.onManagerSignPlayer(tp)}
                              className="px-2.5 py-1.5 rounded bg-emerald-600 disabled:bg-slate-800 disabled:text-slate-500 text-white text-xs font-bold"
                            >
                              {signed ? 'تم الضم' : 'تعاقد'}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {career.phase === 'retired_life' && (
                <div className="p-6 rounded-2xl bg-[#0d1522] border border-slate-800 space-y-4">
                  <div className="text-xs text-amber-400 font-semibold">حياة التقاعد والاستقرار</div>
                  <h2 className="text-2xl font-extrabold text-white">
                    إرث الأسطورة {career.profile.fullName}
                  </h2>
                  <p className="text-sm text-slate-300 leading-relaxed">
                    تستمتع الآن بثروتك وعقاراتك وعائلتك في منزلك الفاخر وقاعة البطولات 3D.
                  </p>
                  <div className="flex flex-wrap gap-3">
                    <button
                      onClick={props.onOpenHouse3D}
                      className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold"
                    >
                      التجول في منزلك وقاعة الجوائز 3D
                    </button>
                    <button
                      onClick={props.onAdvanceRetiredWeek}
                      className="px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-sm font-bold"
                    >
                      تقدم أسبوعاً وتحصيل الأرباح (+${passiveIncome.toLocaleString()})
                    </button>
                  </div>
                </div>
              )}

              {/* Attributes & Recent Matches */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="p-5 rounded-2xl bg-[#0d1522] border border-slate-800 space-y-3">
                  <h3 className="text-base font-bold text-white">القدرات الفنية</h3>
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    {[
                      { label: 'السرعة', val: career.attributes.pace },
                      { label: 'التسديد', val: career.attributes.shooting },
                      { label: 'التمرير', val: career.attributes.passing },
                      { label: 'المراوغة', val: career.attributes.dribbling },
                      { label: 'الدفاع', val: career.attributes.defending },
                      { label: 'البدنية', val: career.attributes.physical },
                    ].map((a) => (
                      <div key={a.label} className="space-y-1">
                        <div className="flex justify-between">
                          <span className="text-slate-400">{a.label}</span>
                          <span className="font-mono-num font-bold text-white">{a.val}</span>
                        </div>
                        <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
                          <div className="h-full bg-emerald-500" style={{ width: `${a.val}%` }} />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="p-5 rounded-2xl bg-[#0d1522] border border-slate-800 space-y-3">
                  <h3 className="text-base font-bold text-white">آخر المباريات</h3>
                  {career.recentMatches.length === 0 ? (
                    <div className="text-xs text-slate-400 py-6 text-center">
                      لم تخض أي مباراة رسمية بعد. ابدأ أول مباراة 3D!
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-48 overflow-y-auto">
                      {career.recentMatches.slice(0, 6).map((m, i) => (
                        <div
                          key={i}
                          className="p-2.5 rounded-lg bg-[#080d14] border border-slate-800 flex items-center justify-between text-xs"
                        >
                          <div>
                            <div className="font-bold text-white">
                              ضد {getClubById(m.awayClubId).shortName} ({m.homeScore} - {m.awayScore})
                            </div>
                            <div className="text-[11px] text-slate-400">
                              {m.competition} · أهداف {m.playerGoals} · صناعة {m.playerAssists}
                            </div>
                          </div>
                          <span className="font-mono-num font-bold text-amber-400">
                            {m.playerRating.toFixed(1)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Right Sidebar: Standings & Quick Shortcuts */}
            <div className="lg:col-span-4 space-y-5">
              <div className="p-5 rounded-2xl bg-[#0d1522] border border-slate-800 space-y-3">
                <h3 className="text-base font-bold text-white">ترتيب {club.leagueName}</h3>
                <table className="w-full text-xs text-right">
                  <thead>
                    <tr className="text-slate-400 border-b border-slate-800">
                      <th className="py-1.5">#</th>
                      <th className="py-1.5">النادي</th>
                      <th className="py-1.5">لعب</th>
                      <th className="py-1.5">نقاط</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sortedStandings.map((row, idx) => (
                      <tr
                        key={row.clubId}
                        className={`border-b border-slate-800/50 ${
                          row.clubId === club.id ? 'text-emerald-400 font-bold' : 'text-slate-300'
                        }`}
                      >
                        <td className="py-1.5 font-mono-num">{idx + 1}</td>
                        <td className="py-1.5">{row.clubName}</td>
                        <td className="py-1.5 font-mono-num">{row.played}</td>
                        <td className="py-1.5 font-mono-num">{row.points}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="p-5 rounded-2xl bg-[#0d1522] border border-slate-800 space-y-2.5">
                <h3 className="text-base font-bold text-white">روابط المسيرة السريعة</h3>
                <button
                  type="button"
                  onClick={() => props.onOpenPhone('home')}
                  className="w-full min-h-[42px] py-2 rounded-xl bg-sky-600/20 border border-sky-500/40 hover:bg-sky-600/30 text-sky-300 text-xs font-bold flex items-center justify-center gap-2"
                >
                  <Smartphone className="w-4 h-4" />
                  فتح الجوال التفاعلي ومتجر التطبيقات
                </button>
                <button
                  type="button"
                  onClick={props.onOpenHouse3D}
                  className="w-full min-h-[42px] py-2 rounded-xl bg-emerald-600/20 border border-emerald-500/40 hover:bg-emerald-600/30 text-emerald-300 text-xs font-bold flex items-center justify-center gap-2"
                >
                  <Trophy className="w-4 h-4" />
                  دخول المنزل وقاعة الجوائز 3D
                </button>
                {career.phase === 'active' && (
                  <button
                    type="button"
                    onClick={() => setRetireModal(true)}
                    className="w-full py-2.5 rounded-xl bg-amber-600/20 border border-amber-500/40 hover:bg-amber-600/30 text-amber-300 text-xs font-bold"
                  >
                    إعلان الاعتزال واختيار مسار ما بعد الملاعب
                  </button>
                )}
                <button
                  type="button"
                  onClick={props.onOpenOnlineCareer}
                  className="w-full py-2.5 rounded-xl bg-indigo-600/20 border border-indigo-500/40 hover:bg-indigo-600/30 text-indigo-300 text-xs font-bold"
                >
                  دخول المهنة الأونلاين (مع خويك)
                </button>
                <button
                  type="button"
                  onClick={props.onNewCareer}
                  className="w-full py-2 rounded-xl bg-slate-800/70 hover:bg-slate-700 text-slate-300 text-xs"
                >
                  بدء مسيرة جديدة من عمر 18
                </button>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: SEASONS, CALENDAR, STATS & TROPHIES */}
        {tab === 'seasons' && (
          <div className="space-y-6">
            {/* Accurate Seasonal vs Career Totals */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="p-5 rounded-2xl bg-[#0d1522] border border-slate-800 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-extrabold text-white flex items-center gap-2">
                    <Award className="w-5 h-5 text-emerald-400" />
                    إحصائيات الموسم {career.season}
                  </h2>
                  <span className="text-xs font-mono-num text-slate-400">
                    {seasonStats.matches} مباراة
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-3 text-center">
                  <div className="p-3 rounded-xl bg-[#080d14] border border-slate-800">
                    <div className="text-[11px] text-slate-400">الأهداف</div>
                    <div className="text-xl font-extrabold font-mono-num text-emerald-400">
                      {seasonStats.goals}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-[#080d14] border border-slate-800">
                    <div className="text-[11px] text-slate-400">الصناعة</div>
                    <div className="text-xl font-extrabold font-mono-num text-sky-400">
                      {seasonStats.assists}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-[#080d14] border border-slate-800">
                    <div className="text-[11px] text-slate-400">متوسط التقييم</div>
                    <div className="text-xl font-extrabold font-mono-num text-amber-400">
                      {seasonAvgRating}
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs pt-1">
                  <div className="p-2.5 rounded-lg bg-[#080d14] border border-slate-800 flex justify-between">
                    <span className="text-slate-400">شباك نظيفة / بطاقات</span>
                    <span className="font-mono-num text-white">
                      {seasonStats.cleanSheets} / 🟨 {seasonStats.yellowCards}
                    </span>
                  </div>
                  <div className="p-2.5 rounded-lg bg-[#080d14] border border-slate-800 flex justify-between">
                    <span className="text-slate-400">الكأس والقاري</span>
                    <span className="text-amber-300 font-bold">
                      {seasonStats.cupStage === 'won'
                        ? 'بطل الكأس'
                        : seasonStats.cupStage === 'eliminated'
                          ? 'ودّع الكأس'
                          : 'مستمر'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="p-5 rounded-2xl bg-[#0d1522] border border-slate-800 space-y-3">
                <h2 className="text-lg font-extrabold text-white flex items-center gap-2">
                  <Trophy className="w-5 h-5 text-amber-400" />
                  خزانة الألقاب وإجمالي المسيرة
                </h2>
                <div className="grid grid-cols-3 gap-3 text-center">
                  <div className="p-3 rounded-xl bg-[#080d14] border border-slate-800">
                    <div className="text-[11px] text-slate-400">كل المباريات</div>
                    <div className="text-xl font-extrabold font-mono-num text-white">
                      {career.totalMatches}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-[#080d14] border border-slate-800">
                    <div className="text-[11px] text-slate-400">إجمالي الأهداف</div>
                    <div className="text-xl font-extrabold font-mono-num text-amber-400">
                      {career.totalGoals}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-[#080d14] border border-slate-800">
                    <div className="text-[11px] text-slate-400">البطولات</div>
                    <div className="text-xl font-extrabold font-mono-num text-emerald-400">
                      {career.trophies.length}
                    </div>
                  </div>
                </div>
                {career.trophies.length > 0 ? (
                  <div className="space-y-1.5 max-h-28 overflow-y-auto">
                    {career.trophies.map((t) => (
                      <div
                        key={t.id}
                        className="p-2 rounded-lg bg-[#080d14] border border-amber-500/30 text-xs flex justify-between"
                      >
                        <span className="font-bold text-amber-300">{t.title}</span>
                        <span className="text-slate-400">
                          {t.clubName} · م{t.season}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-xs text-slate-400 text-center py-2">
                    ألقابك تُعرض ثلاثية الأبعاد داخل قاعة الجوائز في منزلك!
                  </div>
                )}
              </div>
            </div>

            {/* 14-Week Calendar */}
            <div className="p-5 rounded-2xl bg-[#0d1522] border border-slate-800 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-extrabold text-white flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-sky-400" />
                  تقويم الموسم {career.season} (14 جولة متسلسلة: دوري، كأس، وبطولة قارية)
                </h3>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-2.5">
                {(career.schedule ?? []).map((fx) => {
                  const opp = getClubById(fx.opponentId);
                  const isCurrent = fx.week === career.week;
                  return (
                    <div
                      key={fx.week}
                      className={`p-3 rounded-xl border text-right space-y-1 ${
                        isCurrent
                          ? 'bg-emerald-950/45 border-emerald-400'
                          : fx.played
                            ? 'bg-[#080d14]/70 border-slate-800 opacity-80'
                            : 'bg-[#080d14] border-slate-800'
                      }`}
                    >
                      <div className="flex items-center justify-between text-[10px]">
                        <span className="font-mono-num font-bold text-slate-400">أسبوع {fx.week}</span>
                        <span
                          className={`font-bold ${
                            fx.competition === 'cup'
                              ? 'text-amber-400'
                              : fx.competition === 'continental'
                                ? 'text-sky-400'
                                : 'text-emerald-400'
                          }`}
                        >
                          {fx.competition === 'cup'
                            ? 'كأس'
                            : fx.competition === 'continental'
                              ? 'قاري'
                              : 'دوري'}
                        </span>
                      </div>
                      <div className="text-xs font-extrabold text-white truncate">{opp.shortName}</div>
                      <div className="text-[10px] font-mono-num text-slate-300">
                        {fx.played
                          ? `النتيجة: ${fx.resultText}`
                          : isCurrent
                            ? '⚡ مباراتك الحالية'
                            : 'قادمة'}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: TRANSFERS, DEADLINE DAY & AGENT */}
        {tab === 'transfers' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 p-6 rounded-2xl bg-[#0d1522] border border-slate-800 space-y-4">
              <div className="text-xs text-sky-400 font-bold">عقدك الحالي والقيمة السوقية</div>
              <h2 className="text-xl font-extrabold text-white">{club.name}</h2>
              <div className="space-y-2 text-sm border-y border-slate-800 py-4">
                <div className="flex justify-between">
                  <span className="text-slate-400">القيمة السوقية</span>
                  <span className="font-mono-num font-bold text-amber-400">
                    ${marketValue.toLocaleString()}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">الراتب الأسبوعي</span>
                  <span className="font-mono-num font-bold text-emerald-400">
                    ${career.contract.weeklySalary.toLocaleString()}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">مكافأة الهدف</span>
                  <span className="font-mono-num text-amber-400">
                    ${career.contract.goalBonus.toLocaleString()}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">رقم القميص</span>
                  <span className="font-mono-num font-bold text-white">#{career.contract.jerseyNumber}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">المدة المتبقية</span>
                  <span className="font-mono-num text-white">
                    {career.contract.yearsRemaining} سنوات
                  </span>
                </div>
              </div>
              <button
                onClick={props.onRenewContract}
                className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold"
              >
                طلب التفاوض على تجديد العقد ورفع الراتب
              </button>
            </div>

            <div className="lg:col-span-7 p-6 rounded-2xl bg-[#0d1522] border border-slate-800 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-xl font-extrabold text-white">عروض الأندية والميركاتو</h2>
                <div className="flex items-center gap-2">
                  {windowStatus.isDeadlineDay && (
                    <span className="px-2.5 py-1 rounded-lg bg-rose-600/25 border border-rose-500/45 text-rose-200 text-xs font-mono-num font-extrabold">
                      إغلاق السوق خلال {String(Math.floor(deadlineClock / 60)).padStart(2, '0')}:
                      {String(deadlineClock % 60).padStart(2, '0')}
                    </span>
                  )}
                  <span
                    className={`text-xs font-bold ${
                      windowStatus.open ? 'text-emerald-400' : 'text-amber-400'
                    }`}
                  >
                    {windowStatus.label}
                  </span>
                </div>
              </div>

              {career.offers.length === 0 ? (
                <p className="text-sm text-slate-400 py-8 text-center leading-relaxed">
                  {windowStatus.open
                    ? 'لا توجد عروض مناسبة هذا الأسبوع. خض المباراة القادمة أو قدّم أداءً قوياً لتصلك العروض!'
                    : 'سوق الانتقالات مغلق حالياً وعقدك لا يزال سارياً. تصل العروض في الأسابيع 1-2 و 7-8 أو عند انتهاء عقدك.'}
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {career.offers.map((offer) => {
                    const oc = getClubById(offer.clubId);
                    return (
                      <div
                        key={offer.id}
                        className={`p-4 rounded-xl bg-[#080d14] border space-y-3 ${
                          offer.isDeadlineOffer ? 'border-amber-500/60' : 'border-slate-800'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <div>
                            <div className="font-bold text-white text-base">{oc.name}</div>
                            <div className="text-xs text-slate-400">
                              {oc.leagueName} · قوة {oc.ovr}
                            </div>
                          </div>
                          <span
                            className="w-4 h-4 rounded-full"
                            style={{ backgroundColor: oc.primaryColor }}
                          />
                        </div>
                        <p className="text-xs text-slate-300 leading-relaxed">{offer.reason}</p>
                        {(offer.signingBonus ?? 0) > 0 && (
                          <div className="text-[11px] font-mono-num text-amber-300 font-bold">
                            مكافأة توقيع فورية: +${(offer.signingBonus ?? 0).toLocaleString()}
                          </div>
                        )}
                        <div className="flex justify-between text-xs font-mono-num pt-1 border-t border-slate-800">
                          <span className="text-emerald-400 font-bold">
                            ${offer.weeklySalary.toLocaleString()}/أسبوع
                          </span>
                          <span className="text-slate-400">القميص #{offer.suggestedJersey}</span>
                        </div>
                        <button
                          onClick={() => props.onOpenOffer(offer.id)}
                          className="w-full py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold"
                        >
                          دخول اجتماع التفاوض
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 4: REAL ESTATE, COMMERCIAL PROJECTS & PROFIT REPORTS */}
        {tab === 'realestate' && (
          <div className="space-y-6">
            <div className="p-6 rounded-2xl bg-[#0d1522] border border-slate-800 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-extrabold text-white flex items-center gap-2">
                  <Briefcase className="w-5 h-5 text-emerald-400" />
                  العقارات، المطاعم، والمشاريع الاستثمارية
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  اشترِ منازل أو أراضي وابنِ عليها قصراً أو مطعماً باسمك أو محلات تجارية أو ملعب تدريب خاص!
                </p>
              </div>
              <button
                onClick={props.onOpenHouse3D}
                className="px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-sm"
              >
                الدخول لمنزلك وقاعة الجوائز 3D
              </button>
            </div>

            {/* Interactive Business Challenge Event */}
            {career.pendingBusinessEvent && (
              <div className="p-5 rounded-2xl bg-gradient-to-l from-amber-950/50 to-[#0d1522] border border-amber-500/50 space-y-3">
                <div className="text-xs font-extrabold text-amber-400 flex items-center gap-1.5">
                  <TrendingUp className="w-4 h-4" />
                  قرار استثماري عاجل — {career.pendingBusinessEvent.propertyName}
                </div>
                <div className="text-base font-extrabold text-white">
                  {career.pendingBusinessEvent.title}
                </div>
                <p className="text-xs text-slate-300">{career.pendingBusinessEvent.description}</p>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {career.pendingBusinessEvent.options.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={career.bankBalance < opt.cost}
                      onClick={() => props.onResolveBusinessEvent(opt.id)}
                      className="p-3.5 rounded-xl bg-[#080d14] hover:border-amber-400 border border-slate-700 disabled:opacity-45 text-right space-y-1"
                    >
                      <div className="text-xs font-extrabold text-white">{opt.label}</div>
                      <div className="text-[11px] text-emerald-400">{opt.summary}</div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Properties Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {career.properties.map((prop) => {
                const isActive = career.activeHouseId === prop.id;
                return (
                  <div
                    key={prop.id}
                    className="p-5 rounded-2xl bg-[#0d1522] border border-slate-800 space-y-3 flex flex-col justify-between"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-white text-base">{prop.name}</span>
                        <span className="text-[11px] text-emerald-400">
                          {prop.kind === 'land' ? 'أرض استثمارية' : 'منزل جاهز'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 leading-relaxed">{prop.description}</p>
                      <div className="text-xs font-mono-num text-amber-400">
                        {prop.owned ? 'مملوكة' : `السعر: $${prop.price.toLocaleString()}`}
                      </div>
                      {prop.weeklyIncome > 0 && (
                        <div className="text-xs text-emerald-400 font-mono-num">
                          أرباح أسبوعية صافية: +${prop.weeklyIncome.toLocaleString()}
                        </div>
                      )}
                      {prop.trainingBonus > 0 && (
                        <div className="text-xs text-sky-400 font-mono-num">
                          مكافأة تدريب: +{prop.trainingBonus}%
                        </div>
                      )}
                    </div>

                    {!prop.owned ? (
                      <button
                        disabled={career.bankBalance < prop.price}
                        onClick={() => props.onBuyProperty(prop.id)}
                        className="w-full py-2.5 rounded-xl bg-emerald-600 disabled:bg-slate-800 disabled:text-slate-500 text-white text-xs font-bold"
                      >
                        شراء العقار
                      </button>
                    ) : prop.kind === 'land' && prop.buildType === 'none' ? (
                      <div className="space-y-2 pt-2 border-t border-slate-800">
                        <div className="text-xs font-bold text-white">اختر مشروع البناء على الأرض:</div>
                        {LAND_BUILD_OPTIONS.map((opt) => (
                          <button
                            key={opt.type}
                            disabled={career.bankBalance < opt.cost}
                            onClick={() => props.onBuildOnLand(prop.id, opt.type)}
                            className="w-full p-2.5 rounded-lg bg-[#080d14] hover:border-emerald-500 border border-slate-800 text-right disabled:opacity-45"
                          >
                            <div className="flex justify-between text-xs font-bold text-white">
                              <span>{opt.label}</span>
                              <span className="font-mono-num text-amber-400">
                                ${(opt.cost / 1000).toFixed(0)}K
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-400 mt-0.5">{opt.description}</div>
                          </button>
                        ))}
                      </div>
                    ) : prop.buildType === 'small_house' || prop.buildType === 'luxury_mansion' ? (
                      <button
                        onClick={() => props.onSetActiveHouse(prop.id)}
                        className={`w-full py-2.5 rounded-xl text-xs font-bold ${
                          isActive
                            ? 'bg-emerald-950/70 border border-emerald-500 text-emerald-300'
                            : 'bg-slate-800 hover:bg-slate-700 text-white'
                        }`}
                      >
                        {isActive ? 'السكن الرئيسي الحالي' : 'الانتقال للسكن هنا'}
                      </button>
                    ) : (
                      <div className="text-xs text-emerald-400 font-semibold text-center py-2 bg-[#080d14] rounded-lg">
                        مشروع تجاري نشط ويدر أرباحاً
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Weekly Profit Reports */}
            {(career.businessReports ?? []).length > 0 && (
              <div className="p-5 rounded-2xl bg-[#0d1522] border border-slate-800 space-y-3">
                <h3 className="text-base font-extrabold text-white">تقارير أرباح مشاريعك التجارية</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {(career.businessReports ?? []).slice(0, 6).map((rep) => (
                    <div
                      key={rep.id}
                      className="p-3 rounded-xl bg-[#080d14] border border-slate-800 space-y-1 text-xs"
                    >
                      <div className="flex justify-between">
                        <span className="font-bold text-white">{rep.propertyName}</span>
                        <span className="font-mono-num font-bold text-emerald-400">
                          {rep.revenue >= 0 ? `+$${rep.revenue.toLocaleString()}` : `-$${Math.abs(rep.revenue).toLocaleString()}`}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400">
                        م{rep.season} أ{rep.week} · {rep.note}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 5: SPONSORS & CARS */}
        {tab === 'lifestyle' && (
          <div className="space-y-6">
            <div className="p-6 rounded-2xl bg-[#0d1522] border border-slate-800 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-xl font-extrabold text-white">عقود الرعاية والإعلانات التجارية</h2>
                <span className="text-xs font-mono-num text-amber-300 font-bold">
                  مضاعف الرعاية الحالي: ×{(career.sponsorMultiplier ?? 1).toFixed(2)}
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {career.sponsors.map((sp) => {
                  const eligible = career.ovr >= sp.minOvr && career.fame >= sp.minFame;
                  return (
                    <div
                      key={sp.id}
                      className="p-4 rounded-xl bg-[#080d14] border border-slate-800 space-y-2.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-white text-sm">{sp.brandName}</span>
                        <span className="text-[11px] text-slate-400">{sp.category}</span>
                      </div>
                      <div className="text-xs text-slate-300 font-mono-num">
                        دخل أسبوعي: ${sp.weeklyIncome.toLocaleString()} · مكافأة إعلان: $
                        {sp.shootBonus.toLocaleString()}
                      </div>
                      <div className="text-[11px] text-slate-400 font-mono-num">
                        المطلوب: {sp.minOvr} OVR · {sp.minFame} شهرة
                      </div>
                      {sp.active ? (
                        <button
                          onClick={() => props.onShootAd(sp.id)}
                          className="w-full py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold"
                        >
                          تصوير حملة إعلانية (+${sp.shootBonus.toLocaleString()})
                        </button>
                      ) : (
                        <button
                          disabled={!eligible}
                          onClick={() => props.onSignSponsor(sp.id)}
                          className="w-full py-2 rounded-lg bg-emerald-600 disabled:bg-slate-800 disabled:text-slate-500 text-white text-xs font-bold"
                        >
                          {eligible ? `توقيع العقد (+$${sp.signingBonus.toLocaleString()})` : 'غير مؤهل بعد'}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="p-6 rounded-2xl bg-[#0d1522] border border-slate-800 space-y-4">
              <h2 className="text-xl font-extrabold text-white flex items-center gap-2">
                <Car className="w-5 h-5 text-sky-400" />
                معرض السيارات الفارهة (تظهر أمام منزلك 3D)
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {career.cars.map((car) => (
                  <div
                    key={car.id}
                    className="p-4 rounded-xl bg-[#080d14] border border-slate-800 space-y-2.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-white text-sm">{car.name}</span>
                      <span
                        className="w-5 h-3 rounded"
                        style={{ backgroundColor: car.colorHex }}
                      />
                    </div>
                    <div className="text-xs text-slate-400">
                      {car.category} · السرعة القصوى {car.topSpeedKmh} كم/س
                    </div>
                    <div className="text-sm font-mono-num font-bold text-amber-400">
                      ${car.price.toLocaleString()}
                    </div>
                    <button
                      disabled={car.owned || career.bankBalance < car.price}
                      onClick={() => props.onBuyCar(car.id)}
                      className="w-full py-2 rounded-lg bg-emerald-600 disabled:bg-slate-800 disabled:text-slate-500 text-white text-xs font-bold"
                    >
                      {car.owned ? 'مملوكة في المرآب' : 'شراء السيارة'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 6: FAMILY, SON HERITAGE & PRESS */}
        {tab === 'family' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="p-6 rounded-2xl bg-[#0d1522] border border-slate-800 space-y-4">
              <h2 className="text-xl font-extrabold text-white flex items-center gap-2">
                <Users className="w-5 h-5 text-emerald-400" />
                العائلة وتوريث الموهبة للأبناء
              </h2>
              {career.family.maritalStatus === 'single' ? (
                <p className="text-sm text-slate-300 leading-relaxed">
                  تركز حالياً في بداية مسيرتك الكروية. مع تقدمك في المواسم والعمر (من 22 سنة فما فوق) ستكوّن عائلتك الخاصة وستظهر داخل منزلك 3D لدعمك وتوريث موهبتك لابنك!
                </p>
              ) : (
                <div className="space-y-4">
                  <div className="p-4 rounded-xl bg-[#080d14] border border-slate-800">
                    <div className="text-xs text-emerald-400">شريكة الحياة</div>
                    <div className="text-lg font-bold text-white">{career.family.spouseName}</div>
                    <div className="text-xs text-slate-400">
                      متزوج منذ عمر {career.family.marriageAge} سنة · سعادة الأسرة {career.family.happiness}%
                    </div>
                  </div>
                  {career.family.children.map((ch) => (
                    <div
                      key={ch.id}
                      className="p-4 rounded-xl bg-[#080d14] border border-slate-800 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-bold text-white flex items-center gap-2">
                            <span>
                              {ch.name} ({ch.age} سنة)
                            </span>
                            {ch.proDebuted && (
                              <span className="px-2 py-0.5 rounded bg-amber-500 text-slate-950 text-[10px] font-extrabold">
                                لاعب شباب صاعد!
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-slate-400 mt-0.5">
                            المركز: {ch.position ?? career.profile.primaryPosition} ·{' '}
                            {ch.academyClub ?? 'أكاديمية الناشئين'} · أهداف الناشئين: {ch.goals ?? 0}
                          </div>
                        </div>
                        <div className="text-left font-mono-num">
                          <div className="text-xs font-extrabold text-emerald-400">
                            موهبة {ch.youthRating}
                          </div>
                          <div className="text-[10px] text-sky-300">شغف {ch.footballPassion}%</div>
                        </div>
                      </div>
                      {ch.mentalityNote && (
                        <div className="text-[11px] text-amber-200 bg-[#0d1522] px-2.5 py-1.5 rounded-lg">
                          تطور الموهبة: {ch.mentalityNote}
                        </div>
                      )}
                      {ch.age >= 6 && (
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <button
                            type="button"
                            onClick={() => props.onMentorChild(ch.id, 'technique')}
                            className="py-2 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold"
                          >
                            تدريب المهارة
                          </button>
                          <button
                            type="button"
                            onClick={() => props.onMentorChild(ch.id, 'mentality')}
                            className="py-2 px-2.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-bold"
                          >
                            العقلية والشغف
                          </button>
                          <button
                            type="button"
                            disabled={career.bankBalance < 15000}
                            onClick={() => props.onMentorChild(ch.id, 'academy')}
                            className="py-2 px-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 text-[11px] font-extrabold"
                          >
                            أكاديمية النادي ($15K)
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="p-6 rounded-2xl bg-[#0d1522] border border-slate-800 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-extrabold text-white">أخبار الصحافة والإعلام</h2>
                <span className="text-xs font-mono-num text-amber-400 font-bold">
                  علاقة الصحافة: {career.pressMood ?? 65}%
                </span>
              </div>
              <div className="space-y-3 max-h-[440px] overflow-y-auto">
                {career.news.map((n) => (
                  <div
                    key={n.id}
                    className="p-3.5 rounded-xl bg-[#080d14] border border-slate-800 space-y-1"
                  >
                    <div className="text-[11px] text-amber-400">
                      {n.outlet} · الموسم {n.season} الأسبوع {n.week}
                    </div>
                    <div className="font-bold text-sm text-white">{n.headline}</div>
                    <p className="text-xs text-slate-300">{n.summary}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Retirement Choice Modal */}
      {retireModal && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-xl bg-[#0f172a] border border-slate-700 rounded-2xl p-6 space-y-5">
            <div className="text-center space-y-1">
              <div className="text-xs text-amber-400 font-bold">وداعاً للملاعب كلاعب</div>
              <h2 className="text-2xl font-extrabold text-white">اختر مسارك بعد الاعتزال</h2>
              <p className="text-xs text-slate-400">
                أنهيت مسيرتك بـ {career.totalGoals} هدفاً و {career.trophies.length} بطولة. ماذا ستفعل الآن؟
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <button
                onClick={() => {
                  setRetireModal(false);
                  props.onRetireChoose('manager');
                }}
                className="p-5 rounded-xl bg-[#080d14] border border-emerald-500/50 hover:border-emerald-400 text-right space-y-2"
              >
                <div className="text-base font-extrabold text-emerald-400">التحول إلى مدير فني (مدرب)</div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  قُد الأندية فنياً، ضع الخطط والتشكيلات، تعاقد مع اللاعبين، وشاهد فريقك ينتصر في مباريات 3D من خط التماس.
                </p>
              </button>
              <button
                onClick={() => {
                  setRetireModal(false);
                  props.onRetireChoose('retired_life');
                }}
                className="p-5 rounded-xl bg-[#080d14] border border-amber-500/50 hover:border-amber-400 text-right space-y-2"
              >
                <div className="text-base font-extrabold text-amber-400">حياة التقاعد والاستقرار</div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  استمتع بمنزلك 3D وقاعة الجوائز وثروتك وعائلتك، وأدر عقاراتك ومطعمك التجاري.
                </p>
              </button>
            </div>
            <button
              onClick={() => setRetireModal(false)}
              className="w-full py-2.5 rounded-xl bg-slate-800 text-slate-300 text-xs font-bold"
            >
              تراجع والاستمرار في اللعب
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
