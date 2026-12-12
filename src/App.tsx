import { useEffect, useMemo, useRef, useState } from 'react';
import AccountCareersView from './components/AccountCareersView';
import AdminDashboardView from './components/AdminDashboardView';
import CareerHubView from './components/CareerHubView';
import CeremonyAndPressModal from './components/CeremonyAndPressModal';
import CreatePlayerView from './components/CreatePlayerView';
import { DevicePickerModal } from './components/DeviceControlSelector';
import NegotiationView from './components/NegotiationView';
import OnlineCareerView from './components/OnlineCareerView';
import PhoneModal, { PhoneScreenRoute } from './components/PhoneModal';
import SeasonAwardsModal from './components/SeasonAwardsModal';
import House3D from './components/three/House3D';
import Match3D from './components/three/Match3D';
import TrainingDrill3D from './components/three/TrainingDrill3D';
import Unveiling3D from './components/three/Unveiling3D';
import { LAND_BUILD_OPTIONS } from './data/clubs';
import {
  createCareerApi,
  deleteCareerApi,
  getActiveCareer,
  getLegacyLocalCareers,
  loginAccountApi,
  MAX_CAREERS_PER_ACCOUNT,
  registerAccountApi,
  saveLocalAccountSnapshot,
  selectCareerApi,
  selectLocalCareer,
  setUnauthorizedHandler,
  updateCareerApi,
} from './engine/accountStorage';
import {
  applyTrainingResult,
  completeMatchAndAdvanceWeek,
  createInitialSchedule,
  createLeagueStandings,
  createNewCareer,
  createTransferPressEvent,
  DEFAULT_INSTALLED_APPS,
  generateRivalsForClub,
  getClubById,
  getCurrentFixture,
  getNationalMatchInfo,
  getWeeklyPassiveIncome,
  mentorYouthChild,
  normalizeCareerState,
  resolveBusinessEvent,
  resolveCeremonyOrPressAnswer,
  resolveSocialDilemma,
  respondToRivalQuote,
} from './engine/careerLogic';
import { hasChosenDeviceBefore, markDeviceChosen } from './engine/deviceControl';
import {
  CareerState,
  Difficulty,
  GameScreen,
  PlayerProfile,
  TrainingDrillType,
  UserAccount,
  WeatherCondition,
} from './types/career';
import { soundFX } from './utils/audio';

interface AdminSession {
  token: string;
  name: string;
  email: string;
}

export default function App() {
  const [token, setToken] = useState<string | null>(null);
  const [currentAccount, setCurrentAccount] = useState<UserAccount | null>(null);
  const [adminSession, setAdminSession] = useState<AdminSession | null>(null);
  const [screen, setScreen] = useState<GameScreen>('auth');

  const [limitWarning, setLimitWarning] = useState(false);
  const [activeDrill, setActiveDrill] = useState<TrainingDrillType>('shooting');
  const [activeOfferId, setActiveOfferId] = useState<string | null>(null);
  const [isNationalMatch, setIsNationalMatch] = useState(false);
  const [isManagerMatch, setIsManagerMatch] = useState(false);
  const [matchWeather, setMatchWeather] = useState<WeatherCondition>('clear');
  const [ceremonyModalOpen, setCeremonyModalOpen] = useState(false);
  const [seasonAwardsOpen, setSeasonAwardsOpen] = useState(false);
  const [phoneOpen, setPhoneOpen] = useState(false);
  const [phoneInitialRoute, setPhoneInitialRoute] = useState<PhoneScreenRoute>('lock');
  const [muted, setMuted] = useState(false);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);
  const [showInitialDevicePicker, setShowInitialDevicePicker] = useState(
    () => !hasChosenDeviceBefore()
  );

  const legacyLocalCareers = useMemo(() => getLegacyLocalCareers(), []);
  const rawCareer = getActiveCareer(currentAccount);
  const career = useMemo(() => (rawCareer ? normalizeCareerState(rawCareer) : null), [rawCareer]);

  const currentAccountRef = useRef<UserAccount | null>(null);
  currentAccountRef.current = currentAccount;
  const tokenRef = useRef<string | null>(null);
  tokenRef.current = token;
  const saveChainRef = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    setUnauthorizedHandler((msg) => {
      setToken(null);
      setCurrentAccount(null);
      currentAccountRef.current = null;
      tokenRef.current = null;
      setAdminSession(null);
      setActiveOfferId(null);
      setPhoneOpen(false);
      setSessionNotice(msg);
      setScreen('auth');
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  const setCareer = (
    updater: CareerState | null | ((prev: CareerState | null) => CareerState | null)
  ) => {
    const acc = currentAccountRef.current;
    const tok = tokenRef.current;
    if (!acc) return;
    const prevRaw = getActiveCareer(acc);
    const prevCareer = prevRaw ? normalizeCareerState(prevRaw) : null;
    const nextCareer = typeof updater === 'function' ? updater(prevCareer) : updater;
    if (!nextCareer) return;

    const updatedAccount: UserAccount = {
      ...acc,
      activeCareerId: nextCareer.id,
      careers: acc.careers.map((c) => (c.id === nextCareer.id ? nextCareer : c)),
    };
    currentAccountRef.current = updatedAccount;
    setCurrentAccount(updatedAccount);
    saveLocalAccountSnapshot(updatedAccount);

    if (tok) {
      saveChainRef.current = saveChainRef.current
        .then(async () => {
          await updateCareerApi(tok, nextCareer);
        })
        .catch(() => {
          // Transient sync errors do not freeze client gameplay
        });
    }
  };

  const handleToggleMute = () => {
    soundFX.muted = !muted;
    setMuted(!muted);
  };

  const openPhoneAt = (route: PhoneScreenRoute = 'lock') => {
    setPhoneInitialRoute(route);
    setPhoneOpen(true);
  };

  const handleStartCareer = async (
    profile: PlayerProfile,
    difficulty: Difficulty,
    startingClubId: string
  ) => {
    if (!currentAccountRef.current || !tokenRef.current) {
      setScreen('auth');
      return;
    }
    if (currentAccountRef.current.careers.length >= MAX_CAREERS_PER_ACCOUNT) {
      setLimitWarning(true);
      setScreen('careers');
      return;
    }
    const newState = createNewCareer(profile, difficulty, startingClubId);
    try {
      const updatedAccount = await createCareerApi(tokenRef.current, newState);
      currentAccountRef.current = updatedAccount;
      setCurrentAccount(updatedAccount);
      setLimitWarning(false);
      setScreen('hub');
    } catch {
      setLimitWarning(true);
      setScreen('careers');
    }
  };

  const handleLogout = () => {
    setToken(null);
    setCurrentAccount(null);
    currentAccountRef.current = null;
    tokenRef.current = null;
    setAdminSession(null);
    setLimitWarning(false);
    setActiveOfferId(null);
    setPhoneOpen(false);
    setScreen('auth');
  };

  const renderMainScreen = () => {
    // --- ADMIN CONTROL PANEL ---
    if (screen === 'admin' && adminSession) {
      return (
        <AdminDashboardView
          token={adminSession.token}
          adminInfo={{ name: adminSession.name, email: adminSession.email }}
          onLogout={handleLogout}
        />
      );
    }

    // --- ONLINE CO-OP CAREER ROOM & 3D MATCH ---
    if (screen === 'online' && currentAccount && token) {
      return (
        <OnlineCareerView
          token={token}
          account={currentAccount}
          onBack={() => setScreen(career ? 'hub' : 'careers')}
        />
      );
    }

    // --- AUTH OR 5-SLOT CAREERS VIEW ---
    if (screen === 'auth' || screen === 'careers' || !currentAccount || !token) {
      return (
        <>
          {showInitialDevicePicker && (
            <DevicePickerModal
              onSelect={(mode) => {
                markDeviceChosen(mode);
                setShowInitialDevicePicker(false);
              }}
            />
          )}
          <AccountCareersView
            token={token}
            currentAccount={screen === 'auth' ? null : currentAccount}
            limitWarning={limitWarning}
            sessionNotice={sessionNotice}
            legacyLocalCareers={legacyLocalCareers}
            onRegister={async (name, email, password) => {
              try {
                setSessionNotice(null);
                const res = await registerAccountApi(name, email, password);
                if (res.role === 'admin' && res.admin) {
                  setAdminSession({
                    token: res.token,
                    name: res.admin.name,
                    email: res.admin.email,
                  });
                  setToken(null);
                  setCurrentAccount(null);
                  setLimitWarning(false);
                  setScreen('admin');
                  return null;
                }
                if (res.account) {
                  setToken(res.token);
                  setCurrentAccount(res.account);
                  setAdminSession(null);
                  setLimitWarning(false);
                  setScreen('careers');
                  return null;
                }
                return 'تعذر إنشاء الحساب.';
              } catch (err) {
                return err instanceof Error ? err.message : 'تعذر إنشاء الحساب.';
              }
            }}
            onLogin={async (name, email, password) => {
              try {
                setSessionNotice(null);
                const res = await loginAccountApi(name, email, password);
                if (res.role === 'admin' && res.admin) {
                  setAdminSession({
                    token: res.token,
                    name: res.admin.name,
                    email: res.admin.email,
                  });
                  setToken(null);
                  setCurrentAccount(null);
                  setLimitWarning(false);
                  setScreen('admin');
                  return null;
                }
                if (res.account) {
                  setToken(res.token);
                  setCurrentAccount(res.account);
                  setAdminSession(null);
                  setLimitWarning(false);
                  setScreen('careers');
                  return null;
                }
                return 'بيانات الدخول غير صحيحة.';
              } catch (err) {
                return err instanceof Error ? err.message : 'بيانات الدخول غير صحيحة.';
              }
            }}
            onLogout={handleLogout}
            onSelectCareer={async (careerId) => {
              if (!tokenRef.current || !currentAccountRef.current) return;
              try {
                const updatedAccount = await selectCareerApi(tokenRef.current, careerId);
                currentAccountRef.current = updatedAccount;
                setCurrentAccount(updatedAccount);
                setLimitWarning(false);
                setScreen('hub');
              } catch {
                const updatedAccount = selectLocalCareer(currentAccountRef.current, careerId);
                currentAccountRef.current = updatedAccount;
                setCurrentAccount(updatedAccount);
                setScreen('hub');
              }
            }}
            onDeleteCareer={async (careerId) => {
              if (!tokenRef.current || !currentAccountRef.current) return;
              try {
                const updatedAccount = await deleteCareerApi(tokenRef.current, careerId);
                currentAccountRef.current = updatedAccount;
                setCurrentAccount(updatedAccount);
                setLimitWarning(false);
              } catch {
                // ignore transient delete error
              }
            }}
            onImportLegacyCareer={async (legacyCareer) => {
              if (!tokenRef.current || !currentAccountRef.current) {
                return 'يجب تسجيل الدخول أولاً.';
              }
              try {
                const updatedAccount = await createCareerApi(
                  tokenRef.current,
                  normalizeCareerState(legacyCareer)
                );
                currentAccountRef.current = updatedAccount;
                setCurrentAccount(updatedAccount);
                setLimitWarning(false);
                return null;
              } catch (err) {
                return err instanceof Error ? err.message : 'تعذر استيراد المسيرة.';
              }
            }}
            onCreateNewCareer={() => {
              if (!currentAccount) return;
              if (currentAccount.careers.length >= MAX_CAREERS_PER_ACCOUNT) {
                setLimitWarning(true);
                return;
              }
              setLimitWarning(false);
              setScreen('create');
            }}
            onOpenOnlineCareer={() => {
              if (!tokenRef.current) return;
              setLimitWarning(false);
              setScreen('online');
            }}
          />
        </>
      );
    }

    if (screen === 'create' || !career) {
      return (
        <CreatePlayerView
          onStartCareer={handleStartCareer}
          accountName={currentAccount.displayName}
          savedCount={currentAccount.careers.length}
          maxCareers={MAX_CAREERS_PER_ACCOUNT}
          onBackToCareers={() => {
            setLimitWarning(false);
            setScreen('careers');
          }}
        />
      );
    }

    const currentFixture = getCurrentFixture(career);
    const clubOpponent = getClubById(currentFixture.opponentId);

    if (screen === 'training3d') {
      return (
        <TrainingDrill3D
          career={career}
          drill={activeDrill}
          onCancel={() => setScreen('hub')}
          onFinish={(scorePct) => {
            setCareer((prev) => (prev ? applyTrainingResult(prev, activeDrill, scorePct) : prev));
            setScreen('hub');
          }}
        />
      );
    }

    if (screen === 'match3d') {
      const natInfo = getNationalMatchInfo(career);
      const matchOpponent = isNationalMatch ? natInfo.awayTeam : clubOpponent;
      const matchHome = isNationalMatch ? natInfo.homeTeam : undefined;
      const isKnockout = isNationalMatch
        ? natInfo.stage === 'quarter' || natInfo.stage === 'semi' || natInfo.stage === 'final'
        : currentFixture.isKnockout;
      const rivalForMatch = !isNationalMatch
        ? (career.rivals ?? []).find((r) => r.clubId === matchOpponent.id) ?? null
        : null;

      return (
        <Match3D
          career={career}
          opponent={matchOpponent}
          homeTeamOverride={matchHome}
          competitionLabel={isNationalMatch ? natInfo.stageLabel : currentFixture.competitionLabel}
          isNationalTeam={isNationalMatch}
          isManagerMode={isManagerMatch}
          weather={matchWeather}
          isKnockout={isKnockout}
          rival={rivalForMatch}
          onMatchComplete={(res) => {
            let triggeredAwards = false;
            let triggeredCeremonyOrPress = false;
            setCareer((prev) => {
              if (!prev) return prev;
              if (isManagerMatch && prev.managerState) {
                const won = res.playerScore > res.opponentScore;
                const drawn = res.playerScore === res.opponentScore;
                const nextWeek = prev.week >= 14 ? 1 : prev.week + 1;
                const nextSeason = prev.week >= 14 ? prev.season + 1 : prev.season;
                return {
                  ...prev,
                  season: nextSeason,
                  week: nextWeek,
                  bankBalance: prev.bankBalance + getWeeklyPassiveIncome(prev) + 25000,
                  managerState: {
                    ...prev.managerState,
                    wins: prev.managerState.wins + (won ? 1 : 0),
                    draws: prev.managerState.draws + (drawn ? 1 : 0),
                    losses: prev.managerState.losses + (!won && !drawn ? 1 : 0),
                  },
                };
              }
              const nextState = completeMatchAndAdvanceWeek(prev, {
                opponentId: matchOpponent.id,
                playerScore: res.playerScore,
                opponentScore: res.opponentScore,
                playerGoals: res.playerGoals,
                playerAssists: res.playerAssists,
                matchRating: res.matchRating,
                minutesPlayed: res.minutesPlayed,
                injuryWeeks: res.injuryWeeks,
                yellowCards: res.yellowCards,
                isNationalTeam: isNationalMatch,
                isWorldCup: isNationalMatch && natInfo.isWorldCup,
              });
              if (nextState.pendingSeasonAwards) {
                triggeredAwards = true;
              } else if (nextState.pendingBallonDor || nextState.pendingPressEvent) {
                triggeredCeremonyOrPress = true;
              }
              return nextState;
            });
            setScreen('hub');
            if (triggeredAwards) {
              setSeasonAwardsOpen(true);
            } else if (triggeredCeremonyOrPress) {
              setCeremonyModalOpen(true);
            }
          }}
        />
      );
    }

    if (screen === 'unveiling3d' && career.pendingUnveilingClubId) {
      return (
        <Unveiling3D
          career={career}
          clubId={career.pendingUnveilingClubId}
          onComplete={() => {
            const hasPendingPress = Boolean(career.pendingPressEvent);
            setCareer((prev) => (prev ? { ...prev, pendingUnveilingClubId: null } : prev));
            setScreen('hub');
            if (hasPendingPress) {
              setCeremonyModalOpen(true);
            }
          }}
        />
      );
    }

    if (screen === 'negotiation' && activeOfferId) {
      const offer = career.offers.find((o) => o.id === activeOfferId);
      if (offer) {
        return (
          <NegotiationView
            career={career}
            offer={offer}
            onWalkAway={(id) => {
              setCareer((prev) =>
                prev ? { ...prev, offers: prev.offers.filter((o) => o.id !== id) } : prev
              );
              setActiveOfferId(null);
              setScreen('hub');
            }}
            onAcceptContract={(signed) => {
              const newClub = getClubById(signed.clubId);
              setCareer((prev) => {
                if (!prev) return prev;
                const prevClubHistory = prev.careerClubIds ?? [prev.contract.clubId];
                const nextClubHistory = prevClubHistory.includes(signed.clubId)
                  ? prevClubHistory
                  : [...prevClubHistory, signed.clubId];
                const transferPress = createTransferPressEvent(prev, newClub);
                return {
                  ...prev,
                  bankBalance: prev.bankBalance + (signed.signingBonus ?? 0),
                  careerClubIds: nextClubHistory,
                  contract: {
                    clubId: signed.clubId,
                    weeklySalary: signed.weeklySalary,
                    goalBonus: signed.goalBonus,
                    yearsRemaining: signed.years,
                    jerseyNumber: signed.jerseyNumber,
                    squadRole: signed.role,
                  },
                  standings: createLeagueStandings(newClub.leagueId),
                  schedule: createInitialSchedule(signed.clubId, prev.season),
                  rivals: generateRivalsForClub(signed.clubId, prev.profile.primaryPosition, prev.ovr),
                  offers: prev.offers.filter((o) => o.id !== activeOfferId),
                  fame: Math.min(100, prev.fame + (signed.isMajorUnveiling ? 12 : 4)),
                  followers: prev.followers + (signed.isMajorUnveiling ? 120000 : 12000),
                  pendingUnveilingClubId: signed.isMajorUnveiling ? signed.clubId : null,
                  pendingPressEvent: transferPress,
                  news: [
                    {
                      id: `tr_${Date.now()}`,
                      outlet: 'شبكة الانتقالات العالمية',
                      headline: `رسمياً: ${prev.profile.fullName} يوقّع لصفوف ${newClub.name} بالقميص #${signed.jerseyNumber}`,
                      summary: `أتم ${newClub.name} التعاقد مع النجم ${prev.profile.fullName} بعقد يمتد لـ ${signed.years} سنوات وبراتب أسبوعي $${signed.weeklySalary.toLocaleString()}.`,
                      season: prev.season,
                      week: prev.week,
                      category: 'انتقالات' as const,
                    },
                    ...prev.news,
                  ].slice(0, 20),
                };
              });
              setActiveOfferId(null);
              if (signed.isMajorUnveiling) {
                setScreen('unveiling3d');
              } else {
                setScreen('hub');
                setCeremonyModalOpen(true);
              }
            }}
          />
        );
      }
    }

    return (
      <>
        {screen === 'house3d' ? (
          <House3D
            career={career}
            onExit={() => setScreen('hub')}
            onOpenPhone={() => openPhoneAt('lock')}
            onTrainSon={() => {
              setCareer((prev) => {
                if (!prev) return prev;
                const firstBoy = prev.family.children.find((c) => c.gender === 'boy') ?? prev.family.children[0];
                if (!firstBoy) return prev;
                return mentorYouthChild(prev, firstBoy.id, 'technique');
              });
              soundFX.playChime();
            }}
          />
        ) : (
          <CareerHubView
            token={token}
            career={career}
            muted={muted}
            accountName={currentAccount.displayName}
            savedCareersCount={currentAccount.careers.length}
            maxCareers={MAX_CAREERS_PER_ACCOUNT}
            nextWeather={matchWeather}
            onChangeWeather={setMatchWeather}
            onOpenCeremonyOrPress={() => setCeremonyModalOpen(true)}
            onOpenSeasonAwards={() => setSeasonAwardsOpen(true)}
            onOpenCareersManager={() => {
              setLimitWarning(false);
              setScreen('careers');
            }}
            onOpenOnlineCareer={() => {
              setScreen('online');
            }}
            onToggleMute={handleToggleMute}
            onStartTraining={(drill) => {
              setActiveDrill(drill);
              setScreen('training3d');
            }}
            onStartMatch={(nt = false, mgr = false) => {
              setIsNationalMatch(nt);
              setIsManagerMatch(mgr);
              setScreen('match3d');
            }}
            onOpenHouse3D={() => setScreen('house3d')}
            onOpenPhone={(route = 'lock') => openPhoneAt(route)}
            onOpenOffer={(offerId) => {
              setActiveOfferId(offerId);
              setScreen('negotiation');
            }}
            onRenewContract={() => {
              const c = getClubById(career.contract.clubId);
              const renewOffer = {
                id: `renew_${Date.now()}`,
                clubId: c.id,
                weeklySalary: Math.round(career.contract.weeklySalary * 1.25),
                goalBonus: Math.round(career.contract.goalBonus * 1.2),
                years: 3,
                suggestedJersey: career.contract.jerseyNumber,
                role: career.contract.squadRole,
                expiresInWeeks: 2,
                isMajorUnveiling: false,
                reason: `مفاوضات تجديد عقدك وتحسين شروطك المالية مع ${c.name}.`,
              };
              setCareer((prev) =>
                prev ? { ...prev, offers: [renewOffer, ...prev.offers] } : prev
              );
              setActiveOfferId(renewOffer.id);
              setScreen('negotiation');
            }}
            onRespondRivalQuote={(rivalId, tone) => {
              soundFX.playChime();
              setCareer((prev) => (prev ? respondToRivalQuote(prev, rivalId, tone) : prev));
            }}
            onResolveSocialDilemma={(choiceId) => {
              soundFX.playChime();
              setCareer((prev) => (prev ? resolveSocialDilemma(prev, choiceId) : prev));
            }}
            onResolveBusinessEvent={(optionId) => {
              soundFX.playChime();
              setCareer((prev) => (prev ? resolveBusinessEvent(prev, optionId) : prev));
            }}
            onMentorChild={(childId, focus) => {
              soundFX.playChime();
              setCareer((prev) => (prev ? mentorYouthChild(prev, childId, focus) : prev));
            }}
            onSignSponsor={(spId) => {
              setCareer((prev) => {
                if (!prev) return prev;
                const sp = prev.sponsors.find((s) => s.id === spId);
                if (!sp || sp.active) return prev;
                soundFX.playChime();
                return {
                  ...prev,
                  bankBalance: prev.bankBalance + sp.signingBonus,
                  fame: Math.min(100, prev.fame + 3),
                  sponsors: prev.sponsors.map((s) => (s.id === spId ? { ...s, active: true } : s)),
                };
              });
            }}
            onShootAd={(spId) => {
              setCareer((prev) => {
                if (!prev) return prev;
                const sp = prev.sponsors.find((s) => s.id === spId);
                if (!sp || !sp.active) return prev;
                soundFX.playCameraShutter();
                return {
                  ...prev,
                  bankBalance: prev.bankBalance + sp.shootBonus,
                  fame: Math.min(100, prev.fame + 2),
                  followers: prev.followers + 18000,
                  sponsors: prev.sponsors.map((s) =>
                    s.id === spId ? { ...s, shootsCompleted: s.shootsCompleted + 1 } : s
                  ),
                };
              });
            }}
            onBuyCar={(carId) => {
              setCareer((prev) => {
                if (!prev) return prev;
                const car = prev.cars.find((c) => c.id === carId);
                if (!car || car.owned || prev.bankBalance < car.price) return prev;
                soundFX.playChime();
                return {
                  ...prev,
                  bankBalance: prev.bankBalance - car.price,
                  fame: Math.min(100, prev.fame + car.prestigeGain),
                  cars: prev.cars.map((c) => (c.id === carId ? { ...c, owned: true } : c)),
                };
              });
            }}
            onBuyProperty={(propId) => {
              setCareer((prev) => {
                if (!prev) return prev;
                const prop = prev.properties.find((p) => p.id === propId);
                if (!prop || prop.owned || prev.bankBalance < prop.price) return prev;
                soundFX.playChime();
                return {
                  ...prev,
                  bankBalance: prev.bankBalance - prop.price,
                  fame: Math.min(100, prev.fame + prop.prestigeBonus),
                  activeHouseId:
                    prop.kind === 'ready_house' ? prop.id : prev.activeHouseId,
                  properties: prev.properties.map((p) =>
                    p.id === propId ? { ...p, owned: true } : p
                  ),
                };
              });
            }}
            onBuildOnLand={(propId, buildType) => {
              const opt = LAND_BUILD_OPTIONS.find((o) => o.type === buildType);
              if (!opt) return;
              setCareer((prev) => {
                if (!prev || prev.bankBalance < opt.cost) return prev;
                soundFX.playChime();
                return {
                  ...prev,
                  bankBalance: prev.bankBalance - opt.cost,
                  fame: Math.min(100, prev.fame + opt.prestigeBonus),
                  activeHouseId:
                    buildType === 'small_house' || buildType === 'luxury_mansion'
                      ? propId
                      : prev.activeHouseId,
                  properties: prev.properties.map((p) =>
                    p.id === propId
                      ? {
                          ...p,
                          buildType,
                          name: `${p.name} — ${opt.label}`,
                          weeklyIncome: opt.weeklyIncome,
                          trainingBonus: opt.trainingBonus,
                          tier: buildType === 'luxury_mansion' ? 4 : p.tier,
                        }
                      : p
                  ),
                };
              });
            }}
            onSetActiveHouse={(propId) => {
              setCareer((prev) => (prev ? { ...prev, activeHouseId: propId } : prev));
            }}
            onRetireChoose={(mode) => {
              setCareer((prev) => {
                if (!prev) return prev;
                soundFX.playWhistle(true);
                return {
                  ...prev,
                  phase: mode,
                  managerState:
                    mode === 'manager'
                      ? {
                          clubId: prev.contract.clubId,
                          formation: '4-3-3',
                          mentality: 'balanced',
                          transferBudget: 12000000,
                          wins: 0,
                          draws: 0,
                          losses: 0,
                          trophiesWon: 0,
                          signedPlayers: [],
                        }
                      : null,
                  news: [
                    {
                      id: `ret_${Date.now()}`,
                      outlet: 'صحيفة الكرة العالمية',
                      headline:
                        mode === 'manager'
                          ? `الأسطورة ${prev.profile.fullName} يعتزل اللعب ويتولى الإدارة الفنية!`
                          : `بعد مسيرة حافلة: ${prev.profile.fullName} يودّع الملاعب`,
                      summary: `أنهى ${prev.profile.fullName} مسيرته الاحترافية بعد تسجيل ${prev.totalGoals} هدفاً في ${prev.totalMatches} مباراة.`,
                      season: prev.season,
                      week: prev.week,
                      category: 'انتقالات' as const,
                    },
                    ...prev.news,
                  ],
                };
              });
            }}
            onAdvanceRetiredWeek={() => {
              setCareer((prev) => {
                if (!prev) return prev;
                const passive = getWeeklyPassiveIncome(prev);
                const nextWeek = prev.week >= 14 ? 1 : prev.week + 1;
                const nextSeason = prev.week >= 14 ? prev.season + 1 : prev.season;
                const aged = nextWeek === 1 ? 1 : 0;
                return {
                  ...prev,
                  season: nextSeason,
                  week: nextWeek,
                  profile: { ...prev.profile, age: prev.profile.age + aged },
                  bankBalance: prev.bankBalance + passive,
                  family: {
                    ...prev.family,
                    children: prev.family.children.map((ch) => ({
                      ...ch,
                      age: ch.age + aged,
                      youthRating:
                        aged && ch.footballPassion > 60
                          ? Math.min(94, ch.youthRating + 2)
                          : ch.youthRating,
                    })),
                  },
                };
              });
            }}
            onUpdateManagerSettings={(formation, mentality) => {
              setCareer((prev) =>
                prev && prev.managerState
                  ? { ...prev, managerState: { ...prev.managerState, formation, mentality } }
                  : prev
              );
            }}
            onManagerSignPlayer={(tp) => {
              setCareer((prev) => {
                if (!prev || !prev.managerState || prev.managerState.transferBudget < tp.price)
                  return prev;
                soundFX.playChime();
                return {
                  ...prev,
                  managerState: {
                    ...prev.managerState,
                    transferBudget: prev.managerState.transferBudget - tp.price,
                    signedPlayers: [
                      ...prev.managerState.signedPlayers,
                      { id: `mp_${Date.now()}`, ...tp },
                    ],
                  },
                };
              });
            }}
            onNewCareer={() => {
              if (currentAccount.careers.length >= MAX_CAREERS_PER_ACCOUNT) {
                setLimitWarning(true);
                setScreen('careers');
              } else {
                setLimitWarning(false);
                setScreen('create');
              }
            }}
          />
        )}

        {phoneOpen && (
          <PhoneModal
            career={career}
            token={token}
            initialRoute={phoneInitialRoute}
            onClose={() => setPhoneOpen(false)}
            onMarkMessagesRead={() =>
              setCareer((prev) =>
                prev
                  ? {
                      ...prev,
                      agentMessages: prev.agentMessages.map((m) => ({ ...m, read: true })),
                    }
                  : prev
              )
            }
            onOpenOffer={(offerId) => {
              setActiveOfferId(offerId);
              setScreen('negotiation');
            }}
            onPostSocial={(text, photoTag = 'match') => {
              setCareer((prev) => {
                if (!prev) return prev;
                soundFX.playChime();
                return {
                  ...prev,
                  followers: prev.followers + 1800 + prev.fame * 85,
                  fame: Math.min(100, prev.fame + 1),
                  socialPosts: [
                    {
                      id: `soc_p_${Date.now()}`,
                      author: prev.profile.fullName,
                      handle: '@official_star',
                      content: text,
                      likes: 450 + prev.fame * 90,
                      season: prev.season,
                      week: prev.week,
                      isPlayerPost: true,
                      photoTag,
                    },
                    ...prev.socialPosts,
                  ].slice(0, 20),
                };
              });
            }}
            onResolveSocialDilemma={(choiceId) => {
              soundFX.playChime();
              setCareer((prev) => (prev ? resolveSocialDilemma(prev, choiceId) : prev));
            }}
            onUpdatePhoneState={(updater) => {
              setCareer((prev) => {
                if (!prev) return prev;
                const currentPs = prev.phoneState ?? {
                  installedApps: [...DEFAULT_INSTALLED_APPS],
                  wallpaper: 'emerald' as const,
                  instagramLikes: {},
                  instagramComments: {},
                  watchedVideoIds: [],
                  gameMakerProjects: [],
                  miniGameHighScore: 0,
                  whatsappReplies: {},
                };
                return {
                  ...prev,
                  phoneState: updater(currentPs),
                };
              });
            }}
            onWatchVideoReward={() => {
              setCareer((prev) =>
                prev
                  ? {
                      ...prev,
                      dressingRoomMorale: Math.min(100, prev.dressingRoomMorale + 2),
                      fame: Math.min(100, prev.fame + 1),
                    }
                  : prev
              );
            }}
          />
        )}

        {seasonAwardsOpen && career.pendingSeasonAwards && (
          <SeasonAwardsModal
            awards={career.pendingSeasonAwards}
            onClaim={() => {
              soundFX.playChime();
              const hasBallonDor = Boolean(career.pendingBallonDor);
              setCareer((prev) =>
                prev ? { ...prev, pendingSeasonAwards: null } : prev
              );
              setSeasonAwardsOpen(false);
              if (hasBallonDor) {
                setCeremonyModalOpen(true);
              }
            }}
          />
        )}

        {ceremonyModalOpen && (career.pendingBallonDor || career.pendingPressEvent) && (
          <CeremonyAndPressModal
            career={career}
            onSelectAnswer={(tone) => {
              soundFX.playChime();
              setCareer((prev) => (prev ? resolveCeremonyOrPressAnswer(prev, tone) : prev));
              setCeremonyModalOpen(false);
            }}
            onClose={() => setCeremonyModalOpen(false)}
          />
        )}
      </>
    );
  };

  return <>{renderMainScreen()}</>;
}
