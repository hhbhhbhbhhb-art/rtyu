import {
  CLUBS,
  INITIAL_CARS,
  INITIAL_PROPERTIES,
  INITIAL_SPONSORS,
  NATIONALITIES,
  NATIONAL_TEAM_COLORS,
} from '../data/clubs';
import {
  BallonDorEvent,
  BusinessChallengeEvent,
  BusinessReportEntry,
  CareerRival,
  CareerState,
  Club,
  Difficulty,
  LeagueStandingRow,
  MatchResultSummary,
  PhoneAppId,
  PlayerAttributes,
  PlayerProfile,
  Position,
  PressConferencePrompt,
  PressResponseTone,
  SeasonAwardSummary,
  SeasonFixture,
  SeasonStats,
  SocialDilemmaEvent,
  SquadRole,
  TrainingDrillType,
  TransferOffer,
  WorldCupStage,
} from '../types/career';

export const DEFAULT_INSTALLED_APPS: PhoneAppId[] = ['whatsapp', 'bank'];

export function getClubById(id: string): Club {
  if (id.startsWith('nt_')) {
    const nat = id.slice(3);
    return getNationalTeamAsClub(nat);
  }
  return CLUBS.find((c) => c.id === id) ?? CLUBS[0];
}

export function getNationalTeamAsClub(nationality: string): Club {
  const cfg = NATIONAL_TEAM_COLORS[nationality] ?? {
    primary: '#15803d',
    secondary: '#ffffff',
    ovr: 76,
    stadium: 'الملعب الوطني الدولي',
  };
  return {
    id: `nt_${nationality}`,
    name: `منتخب ${nationality}`,
    shortName: nationality,
    leagueId: 'intl',
    leagueName: 'البطولات الدولية والمنتخبات',
    country: nationality,
    tier: cfg.ovr >= 85 ? 1 : cfg.ovr >= 78 ? 2 : 3,
    prestige: cfg.ovr,
    ovr: cfg.ovr,
    primaryColor: cfg.primary,
    secondaryColor: cfg.secondary,
    stadiumName: cfg.stadium,
    stadiumCapacity: 65000,
    takenNumbers: [1],
  };
}

export function computeMarketValue(state: {
  ovr: number;
  profile: { age: number };
  fame: number;
  trophiesCount: number;
  ballonDorsWon?: number;
  seasonGoals?: number;
}): number {
  const baseFromOvr = Math.pow(Math.max(1, state.ovr - 52), 2.35) * 4200;
  const ageFactor =
    state.profile.age <= 22
      ? 1.28
      : state.profile.age <= 27
        ? 1.15
        : state.profile.age <= 30
          ? 0.88
          : 0.52;
  const fameMult = 1 + (state.fame / 100) * 0.45;
  const trophyBonus = state.trophiesCount * 1_400_000 + (state.ballonDorsWon ?? 0) * 14_000_000;
  const goalBonus = (state.seasonGoals ?? 0) * 280_000;
  return Math.max(350_000, Math.round((baseFromOvr * ageFactor * fameMult + trophyBonus + goalBonus) / 50_000) * 50_000);
}

export function isTransferWindowOpen(
  week: number,
  yearsRemaining: number
): {
  open: boolean;
  isDeadlineDay: boolean;
  reason: 'summer' | 'winter' | 'free_agent' | 'closed';
  label: string;
} {
  if (yearsRemaining <= 0) {
    return {
      open: true,
      isDeadlineDay: week === 2 || week === 8,
      reason: 'free_agent',
      label: 'انتهى عقدك مع النادي — انتقال حر متاح الآن',
    };
  }
  if (week <= 2) {
    return {
      open: true,
      isDeadlineDay: week === 2,
      reason: 'summer',
      label:
        week === 2
          ? '🔥 اليوم الأخير في الميركاتو الصيفي — عروض عاجلة!'
          : 'فترة الانتقالات الصيفية مفتوحة (الأسبوع 1-2)',
    };
  }
  if (week === 7 || week === 8) {
    return {
      open: true,
      isDeadlineDay: week === 8,
      reason: 'winter',
      label:
        week === 8
          ? '🔥 اليوم الأخير في الميركاتو الشتوي — الحسم قبل الإغلاق!'
          : 'فترة الانتقالات الشتوية مفتوحة (الأسبوع 7-8)',
    };
  }
  return {
    open: false,
    isDeadlineDay: false,
    reason: 'closed',
    label:
      week < 7
        ? 'موسم الانتقالات مغلق (يفتح في الأسبوع 7)'
        : 'موسم الانتقالات مغلق (يفتح في بداية الموسم القادم أو عند انتهاء العقد)',
  };
}

export function getNationalMatchInfo(state: CareerState): {
  available: boolean;
  isWorldCup: boolean;
  stage: WorldCupStage;
  stageLabel: string;
  homeTeam: Club;
  awayTeam: Club;
} {
  const homeTeam = getNationalTeamAsClub(state.profile.nationality);
  const currentStage: WorldCupStage = state.worldCupStage ?? 'none';

  let activeStage: WorldCupStage = currentStage;
  if (
    state.nationalTeamCalledUp &&
    activeStage === 'none' &&
    state.season >= 2 &&
    state.season % 2 === 0 &&
    state.week >= 10 &&
    state.week <= 13
  ) {
    activeStage = 'group';
  }

  const isWorldCup =
    activeStage === 'group' ||
    activeStage === 'quarter' ||
    activeStage === 'semi' ||
    activeStage === 'final';

  const qualifierAvailable = state.nationalTeamCalledUp && (state.week === 4 || state.week === 8);
  const available = state.nationalTeamCalledUp && (isWorldCup || qualifierAvailable);

  if (!isWorldCup) activeStage = qualifierAvailable ? 'qualifiers' : 'none';

  const rivalPool = NATIONALITIES.filter((n) => n !== state.profile.nationality);
  const tierFiltered = rivalPool.filter((n) => {
    const ovr = NATIONAL_TEAM_COLORS[n]?.ovr ?? 76;
    if (activeStage === 'final') return ovr >= 86;
    if (activeStage === 'semi') return ovr >= 84;
    if (activeStage === 'quarter') return ovr >= 80;
    if (activeStage === 'group') return ovr >= 74 && ovr <= 86;
    return true;
  });
  const pool = tierFiltered.length > 0 ? tierFiltered : rivalPool;
  const rivalName = pool[(state.season * 7 + state.week * 3) % pool.length];
  const awayTeam = getNationalTeamAsClub(rivalName);

  const stageLabel =
    activeStage === 'final'
      ? 'نهائي كأس العالم 🏆'
      : activeStage === 'semi'
        ? 'نصف نهائي كأس العالم'
        : activeStage === 'quarter'
          ? 'ربع نهائي كأس العالم'
          : activeStage === 'group'
            ? 'كأس العالم — دور المجموعات'
            : 'تصفيات المنتخب الوطني';

  return {
    available,
    isWorldCup,
    stage: activeStage,
    stageLabel,
    homeTeam,
    awayTeam,
  };
}

export function createInitialAttributes(pos: Position, heightCm: number): PlayerAttributes {
  const base: PlayerAttributes = {
    pace: 62,
    shooting: 57,
    passing: 59,
    dribbling: 60,
    defending: 48,
    physical: 58,
    goalkeeping: 22,
  };

  if (pos === 'ST') {
    base.shooting = 64;
    base.pace = 64;
    base.physical = 61;
  } else if (pos === 'LW' || pos === 'RW') {
    base.pace = 67;
    base.dribbling = 65;
    base.shooting = 60;
  } else if (pos === 'CAM') {
    base.passing = 65;
    base.dribbling = 64;
    base.shooting = 60;
  } else if (pos === 'CM') {
    base.passing = 64;
    base.dribbling = 61;
    base.defending = 56;
  } else if (pos === 'CDM') {
    base.defending = 63;
    base.physical = 63;
    base.passing = 61;
  } else if (pos === 'CB') {
    base.defending = 65;
    base.physical = 65;
    base.shooting = 44;
  } else if (pos === 'LB' || pos === 'RB') {
    base.pace = 65;
    base.defending = 61;
    base.passing = 59;
  } else if (pos === 'GK') {
    base.goalkeeping = 64;
    base.physical = 61;
    base.shooting = 25;
  }

  if (heightCm > 186) {
    base.physical += 2;
    base.pace = Math.max(54, base.pace - 1);
  } else if (heightCm < 174) {
    base.dribbling += 2;
    base.pace += 1;
  }

  return base;
}

export function computeOvr(attrs: PlayerAttributes, pos: Position): number {
  if (pos === 'GK') {
    return Math.round(attrs.goalkeeping * 0.72 + attrs.physical * 0.16 + attrs.passing * 0.12);
  }
  if (pos === 'ST') {
    return Math.round(
      attrs.shooting * 0.34 +
        attrs.pace * 0.22 +
        attrs.dribbling * 0.2 +
        attrs.physical * 0.14 +
        attrs.passing * 0.1
    );
  }
  if (pos === 'LW' || pos === 'RW') {
    return Math.round(
      attrs.pace * 0.28 +
        attrs.dribbling * 0.28 +
        attrs.shooting * 0.2 +
        attrs.passing * 0.16 +
        attrs.physical * 0.08
    );
  }
  if (pos === 'CAM' || pos === 'CM') {
    return Math.round(
      attrs.passing * 0.32 +
        attrs.dribbling * 0.26 +
        attrs.shooting * 0.16 +
        attrs.pace * 0.14 +
        attrs.defending * 0.12
    );
  }
  if (pos === 'CDM') {
    return Math.round(
      attrs.defending * 0.34 +
        attrs.passing * 0.26 +
        attrs.physical * 0.22 +
        attrs.dribbling * 0.1 +
        attrs.pace * 0.08
    );
  }
  return Math.round(
    attrs.defending * 0.38 +
      attrs.physical * 0.26 +
      attrs.pace * 0.16 +
      attrs.passing * 0.12 +
      attrs.dribbling * 0.08
  );
}

export function createLeagueStandings(leagueId: string): LeagueStandingRow[] {
  const leagueClubs = CLUBS.filter((c) => c.leagueId === leagueId);
  return leagueClubs.map((c) => ({
    clubId: c.id,
    clubName: c.name,
    played: 0,
    won: 0,
    drawn: 0,
    lost: 0,
    gf: 0,
    ga: 0,
    points: 0,
  }));
}

export function createEmptySeasonStats(season: number, clubTier: number): SeasonStats {
  return {
    season,
    matches: 0,
    goals: 0,
    assists: 0,
    ratingSum: 0,
    cleanSheets: 0,
    yellowCards: 0,
    cupStage: 'quarter',
    continentalStage: clubTier <= 2 ? 'group' : 'none',
  };
}

export function createInitialSchedule(clubId: string, season: number): SeasonFixture[] {
  const currentClub = getClubById(clubId);
  const sameLeague = CLUBS.filter((c) => c.leagueId === currentClub.leagueId && c.id !== currentClub.id);
  const leaguePool = sameLeague.length > 0 ? sameLeague : CLUBS.filter((c) => c.id !== currentClub.id);
  const cupPool = CLUBS.filter((c) => c.id !== currentClub.id && c.tier <= Math.max(2, currentClub.tier));
  const elitePool = CLUBS.filter((c) => c.id !== currentClub.id && c.tier <= 2);

  const fixtures: SeasonFixture[] = [];
  for (let w = 1; w <= 14; w++) {
    if (w === 5 || w === 9 || w === 13) {
      const opp = (cupPool.length > 0 ? cupPool : leaguePool)[(w + season) % (cupPool.length || leaguePool.length)];
      fixtures.push({
        week: w,
        competition: 'cup',
        competitionLabel:
          w === 5 ? 'ربع نهائي الكأس 🏆' : w === 9 ? 'نصف نهائي الكأس 🏆' : 'نهائي الكأس الذهبي 🏆',
        opponentId: opp.id,
        isKnockout: true,
        played: false,
      });
    } else if (w === 10 && currentClub.tier <= 2 && elitePool.length > 0) {
      const opp = elitePool[(season * 3 + w) % elitePool.length];
      fixtures.push({
        week: w,
        competition: 'continental',
        competitionLabel: 'نصف نهائي البطولة القارية ⭐',
        opponentId: opp.id,
        isKnockout: true,
        played: false,
      });
    } else if (w === 14 && currentClub.tier <= 2 && elitePool.length > 0) {
      const opp = elitePool[(season * 5 + w) % elitePool.length];
      fixtures.push({
        week: w,
        competition: 'continental',
        competitionLabel: 'نهائي دوري الأبطال القاري ⭐',
        opponentId: opp.id,
        isKnockout: true,
        played: false,
      });
    } else {
      const opp = leaguePool[(w + season - 1) % leaguePool.length];
      fixtures.push({
        week: w,
        competition: 'league',
        competitionLabel: currentClub.leagueName,
        opponentId: opp.id,
        isKnockout: false,
        played: false,
      });
    }
  }
  return fixtures;
}

const RIVAL_NAMES_AR = [
  'بدر العليان',
  'ريان الدوسري',
  'ماتيوس سيلفا',
  'أليكس مارتينيز',
  'فهد الشمري',
  'جوليان فابر',
  'كريم بن زياد',
  'ماركو بيليني',
];

export function generateRivalsForClub(clubId: string, playerPos: Position, playerOvr: number): CareerRival[] {
  const club = getClubById(clubId);
  const sameLeague = CLUBS.filter((c) => c.leagueId === club.leagueId && c.id !== club.id);
  const fallback = CLUBS.filter((c) => c.id !== club.id);
  const pool = sameLeague.length >= 2 ? sameLeague : fallback;
  const sorted = [...pool].sort((a, b) => Math.abs(b.ovr - club.ovr) - Math.abs(a.ovr - club.ovr)).reverse();

  return sorted.slice(0, 2).map((rc, idx) => {
    const rivalName = RIVAL_NAMES_AR[(rc.name.length + idx * 3) % RIVAL_NAMES_AR.length];
    const rivalOvr = Math.min(93, Math.max(playerOvr + (idx === 0 ? 2 : -1), rc.ovr));
    return {
      id: `rival_${rc.id}_${idx}`,
      name: rivalName,
      clubId: rc.id,
      position: idx === 0 ? playerPos : playerPos === 'ST' ? 'CAM' : 'ST',
      ovr: rivalOvr,
      seasonGoals: 0,
      seasonAssists: 0,
      seasonAvgRating: 7.0,
      headToHeadWins: 0,
      headToHeadLosses: 0,
      latestQuote:
        idx === 0
          ? `«الأرقام في نهاية الموسم ستثبت من هو النجم الحقيقي في ${club.leagueName}!»`
          : `«مواجهتي المباشرة ضد لاعب ${club.shortName} ستكون اختباراً قوياً للجميع.»`,
      playerReplyTone: null,
    };
  });
}

export function normalizeCareerState(raw: CareerState): CareerState {
  const club = getClubById(raw.contract.clubId);
  const seasonStats = raw.seasonStats ?? createEmptySeasonStats(raw.season, club.tier);
  const schedule =
    raw.schedule && raw.schedule.length === 14
      ? raw.schedule
      : createInitialSchedule(club.id, raw.season);
  const rivals =
    raw.rivals && raw.rivals.length > 0
      ? raw.rivals
      : generateRivalsForClub(club.id, raw.profile.primaryPosition, raw.ovr);
  const careerClubIds =
    raw.careerClubIds && raw.careerClubIds.length > 0 ? raw.careerClubIds : [club.id];
  const marketValue =
    raw.marketValue ??
    computeMarketValue({
      ovr: raw.ovr,
      profile: raw.profile,
      fame: raw.fame,
      trophiesCount: raw.trophies.length,
      ballonDorsWon: raw.ballonDorsWon,
      seasonGoals: seasonStats.goals,
    });
  const phoneState = {
    installedApps: raw.phoneState?.installedApps ?? [...DEFAULT_INSTALLED_APPS],
    wallpaper: raw.phoneState?.wallpaper ?? 'emerald',
    instagramLikes: raw.phoneState?.instagramLikes ?? {},
    instagramComments: raw.phoneState?.instagramComments ?? {},
    watchedVideoIds: raw.phoneState?.watchedVideoIds ?? [],
    gameMakerProjects: raw.phoneState?.gameMakerProjects ?? [],
    miniGameHighScore: raw.phoneState?.miniGameHighScore ?? 0,
    whatsappReplies: raw.phoneState?.whatsappReplies ?? {},
  };

  return {
    ...raw,
    marketValue,
    pressMood: raw.pressMood ?? 65,
    careerClubIds,
    seasonStats,
    schedule,
    rivals,
    businessReports: raw.businessReports ?? [],
    phoneState,
  };
}

export function generateStarterOffers(ovr: number): TransferOffer[] {
  const tier4Clubs = CLUBS.filter((c) => c.tier === 4);
  return tier4Clubs.slice(0, 3).map((club, idx) => {
    const freeNum = [19, 23, 27, 30, 17].find((n) => !club.takenNumbers.includes(n)) ?? 24;
    return {
      id: `init_${club.id}_${idx}`,
      clubId: club.id,
      weeklySalary: 1400 + idx * 350 + (ovr - 58) * 120,
      goalBonus: 400 + idx * 100,
      years: 2,
      suggestedJersey: freeNum,
      role: idx === 0 ? 'starter' : 'rotation',
      expiresInWeeks: 4,
      isMajorUnveiling: false,
      reason: 'عرض احترافي أول لصقل موهبتك الشابة والحصول على دقائق لعب منتظمة.',
    };
  });
}

export function createNewCareer(
  profile: PlayerProfile,
  difficulty: Difficulty,
  startingClubId: string
): CareerState {
  const attrs = createInitialAttributes(profile.primaryPosition, profile.heightCm);
  const ovr = Math.min(64, Math.max(58, computeOvr(attrs, profile.primaryPosition)));
  const club = getClubById(startingClubId);
  const freeJersey = [19, 21, 27, 33].find((n) => !club.takenNumbers.includes(n)) ?? 28;
  const seasonStats = createEmptySeasonStats(1, club.tier);
  const rivals = generateRivalsForClub(club.id, profile.primaryPosition, ovr);

  return {
    id: `career_${Date.now()}`,
    difficulty,
    profile: { ...profile, age: 18 },
    attributes: attrs,
    ovr,
    ovrProgress: 15,
    fame: 6,
    followers: 1200,
    bankBalance: 18000,
    marketValue: computeMarketValue({
      ovr,
      profile: { age: 18 },
      fame: 6,
      trophiesCount: 0,
      ballonDorsWon: 0,
      seasonGoals: 0,
    }),
    season: 1,
    week: 1,
    totalMatches: 0,
    totalGoals: 0,
    totalAssists: 0,
    avgRating: 6.5,
    fitness: 94,
    readiness: 68,
    injuryWeeksRemaining: 0,
    managerTrust: 54,
    dressingRoomMorale: 68,
    pressMood: 65,
    nationalTeamCalledUp: false,
    nationalCaps: 0,
    nationalGoals: 0,
    worldCupStage: 'none',
    worldCupsWon: 0,
    sponsorMultiplier: 1,
    ballonDorsWon: 0,
    careerClubIds: [club.id],
    seasonStats,
    schedule: createInitialSchedule(club.id, 1),
    rivals,
    businessReports: [],
    phoneState: {
      installedApps: [...DEFAULT_INSTALLED_APPS],
      wallpaper: 'emerald',
      instagramLikes: {},
      instagramComments: {},
      watchedVideoIds: [],
      gameMakerProjects: [],
      miniGameHighScore: 0,
      whatsappReplies: {},
    },
    contract: {
      clubId: club.id,
      weeklySalary: 1750,
      goalBonus: 450,
      yearsRemaining: 2,
      jerseyNumber: freeJersey,
      squadRole: 'prospect',
    },
    offers: [],
    sponsors: INITIAL_SPONSORS.map((s) => ({ ...s })),
    cars: INITIAL_CARS.map((c) => ({ ...c })),
    properties: INITIAL_PROPERTIES.map((p) => ({ ...p })),
    activeHouseId: 'prop_apt',
    family: {
      maritalStatus: 'single',
      spouseName: null,
      marriageAge: null,
      happiness: 75,
      children: [],
    },
    agentMessages: [
      {
        id: 'msg_welcome',
        sender: 'كريم المنصور (وكيل أعمالك)',
        title: `أهلاً بك في عالم الاحتراف مع ${club.name}`,
        body: `مبارك توقيع أول عقد احترافي لك بعمر 18 سنة! تقييمك الحالي ${ovr} وهو بداية ممتازة. التزم بالتدريبات قبل كل مباراة، وركز على تقييمك داخل الملعب لكي نبدأ بجلب عروض من الأندية الكبرى.`,
        week: 1,
        season: 1,
        read: false,
        actionType: 'advice',
      },
    ],
    news: [
      {
        id: 'news_debut',
        outlet: 'صحيفة الميدان الرياضية',
        headline: `${club.name} يضم الموهبة الشابة ${profile.fullName} (18 عاماً)`,
        summary: `أعلن ${club.name} التعاقد مع اللاعب الصاعد ${profile.fullName} قادماً من قطاع الشباب لتعزيز صفوف الفريق هذا الموسم.`,
        season: 1,
        week: 1,
        category: 'انتقالات',
      },
    ],
    socialPosts: [
      {
        id: 'soc_1',
        author: 'مدرج الجماهير',
        handle: '@fans_pulse',
        content: `تعاقد مثير للاهتمام مع الشاب ${profile.fullName} في ${club.name}! نتمنى أن نراه في الملعب قريباً.`,
        likes: 142,
        season: 1,
        week: 1,
        photoTag: 'match',
      },
    ],
    trophies: [],
    standings: createLeagueStandings(club.leagueId),
    recentMatches: [],
    trainingDoneThisWeek: false,
    pendingUnveilingClubId: null,
    phase: 'active',
    managerState: null,
  };
}

export function getPrivateTrainingBonus(state: CareerState): number {
  return state.properties
    .filter((p) => p.owned)
    .reduce((sum, p) => sum + p.trainingBonus, 0);
}

export function getWeeklyPassiveIncome(state: CareerState): number {
  const spMult = state.sponsorMultiplier ?? 1;
  const sponsorIncome = state.sponsors
    .filter((s) => s.active)
    .reduce((sum, s) => sum + Math.round(s.weeklyIncome * spMult), 0);
  const propertyIncome = state.properties
    .filter((p) => p.owned)
    .reduce((sum, p) => sum + p.weeklyIncome, 0);
  return sponsorIncome + propertyIncome;
}

export function applyTrainingResult(
  state: CareerState,
  drill: TrainingDrillType,
  scorePct: number
): CareerState {
  const diffMult = state.difficulty === 'easy' ? 1.35 : state.difficulty === 'medium' ? 1.0 : 0.72;
  const houseBonus = 1 + getPrivateTrainingBonus(state) / 100;
  const readinessGain = Math.round((12 + scorePct * 0.22) * houseBonus);
  const nextReadiness = Math.min(100, state.readiness + readinessGain);
  const nextFitness = Math.max(55, state.fitness - 6);

  const attrs = { ...state.attributes };
  const xpBoost = Math.round((8 + scorePct * 0.22) * diffMult * houseBonus);
  let nextProgress = state.ovrProgress + xpBoost;

  if (scorePct >= 60) {
    if (drill === 'shooting' && Math.random() < 0.65) attrs.shooting = Math.min(99, attrs.shooting + 1);
    if (drill === 'passing' && Math.random() < 0.65) attrs.passing = Math.min(99, attrs.passing + 1);
    if (drill === 'dribbling' && Math.random() < 0.65) {
      attrs.dribbling = Math.min(99, attrs.dribbling + 1);
      attrs.pace = Math.min(99, attrs.pace + (Math.random() < 0.45 ? 1 : 0));
    }
    if (drill === 'fitness' && Math.random() < 0.65) {
      attrs.physical = Math.min(99, attrs.physical + 1);
      attrs.pace = Math.min(99, attrs.pace + (Math.random() < 0.35 ? 1 : 0));
    }
    if (drill === 'freekick' && Math.random() < 0.7) {
      attrs.shooting = Math.min(99, attrs.shooting + 1);
      attrs.passing = Math.min(99, attrs.passing + (Math.random() < 0.45 ? 1 : 0));
    }
    if (drill === 'crossing' && Math.random() < 0.68) {
      attrs.passing = Math.min(99, attrs.passing + 1);
      attrs.dribbling = Math.min(99, attrs.dribbling + (Math.random() < 0.45 ? 1 : 0));
    }
    if (drill === 'defending' && Math.random() < 0.68) {
      attrs.defending = Math.min(99, attrs.defending + 1);
      attrs.physical = Math.min(99, attrs.physical + (Math.random() < 0.45 ? 1 : 0));
    }
  }

  let nextOvr = state.ovr;
  if (nextProgress >= 100) {
    nextProgress -= 100;
    const cap = state.profile.age >= 32 ? 93 : 97;
    if (nextOvr < cap) {
      nextOvr += 1;
      attrs.pace = Math.min(99, attrs.pace + (Math.random() < 0.5 ? 1 : 0));
      attrs.shooting = Math.min(99, attrs.shooting + (Math.random() < 0.5 ? 1 : 0));
      attrs.passing = Math.min(99, attrs.passing + (Math.random() < 0.5 ? 1 : 0));
      attrs.dribbling = Math.min(99, attrs.dribbling + (Math.random() < 0.5 ? 1 : 0));
    }
  }

  return {
    ...state,
    attributes: attrs,
    ovr: nextOvr,
    ovrProgress: nextProgress,
    marketValue: computeMarketValue({
      ovr: nextOvr,
      profile: state.profile,
      fame: state.fame,
      trophiesCount: state.trophies.length,
      ballonDorsWon: state.ballonDorsWon,
      seasonGoals: state.seasonStats?.goals ?? 0,
    }),
    readiness: nextReadiness,
    fitness: nextFitness,
    managerTrust: Math.min(100, state.managerTrust + (scorePct >= 60 ? 2 : 0)),
    trainingDoneThisWeek: true,
  };
}

export function getCurrentFixture(state: CareerState): SeasonFixture {
  const club = getClubById(state.contract.clubId);
  const schedule = state.schedule && state.schedule.length === 14
    ? state.schedule
    : createInitialSchedule(club.id, state.season);
  const found = schedule.find((f) => f.week === state.week);
  if (found) {
    const seasonStats = state.seasonStats;
    if (found.competition === 'cup' && seasonStats?.cupStage === 'eliminated') {
      const sameLeague = CLUBS.filter((c) => c.leagueId === club.leagueId && c.id !== club.id);
      const fallbackOpp = (sameLeague.length > 0 ? sameLeague : CLUBS.filter((c) => c.id !== club.id))[
        (state.week - 1) % Math.max(1, sameLeague.length || CLUBS.length - 1)
      ];
      return {
        week: state.week,
        competition: 'league',
        competitionLabel: club.leagueName,
        opponentId: fallbackOpp.id,
        isKnockout: false,
        played: false,
      };
    }
    return found;
  }
  const sameLeague = CLUBS.filter((c) => c.leagueId === club.leagueId && c.id !== club.id);
  const opp = (sameLeague.length > 0 ? sameLeague : CLUBS.filter((c) => c.id !== club.id))[
    (state.week - 1) % Math.max(1, sameLeague.length || 1)
  ];
  return {
    week: state.week,
    competition: 'league',
    competitionLabel: club.leagueName,
    opponentId: opp.id,
    isKnockout: false,
    played: false,
  };
}

export function getNextOpponent(state: CareerState): Club {
  const fixture = getCurrentFixture(state);
  return getClubById(fixture.opponentId);
}

export function generateDynamicOffers(state: CareerState, isDeadline = false): TransferOffer[] {
  const currentClub = getClubById(state.contract.clubId);
  const trophyBoost = state.trophies.length * 1.4;
  const effectiveOvr = state.ovr + Math.min(6, trophyBoost * 0.5);

  const candidates = CLUBS.filter((c) => {
    if (c.id === currentClub.id) return false;
    const diff = c.ovr - effectiveOvr;
    return diff >= -6 && diff <= 12;
  });

  if (candidates.length === 0) return state.offers;

  const picked = candidates.sort(() => Math.random() - 0.5).slice(0, isDeadline ? 2 : 2);
  const existingIds = new Set(state.offers.map((o) => o.clubId));

  const newOffers: TransferOffer[] = picked
    .filter((c) => !existingIds.has(c.id))
    .map((club, i) => {
      const prestigeBonusMult = 1 + Math.min(0.45, state.trophies.length * 0.05 + (state.fame / 100) * 0.2);
      const salaryBase = Math.round(
        (club.prestige * 98 + Math.pow(Math.max(1, state.ovr - 55), 1.92) * 145) *
          (club.tier === 1 ? 1.55 : 1) *
          prestigeBonusMult *
          (isDeadline ? 1.18 : 1)
      );
      const role: SquadRole =
        state.ovr >= club.ovr + 2
          ? 'star'
          : state.ovr >= club.ovr - 2
            ? 'starter'
            : 'rotation';
      const preferredNums = [state.contract.jerseyNumber, 10, 7, 9, 11, 17, 20];
      const suggestedJersey =
        preferredNums.find((n) => !club.takenNumbers.includes(n)) ?? 22 + i;

      return {
        id: `offer_${club.id}_s${state.season}w${state.week}${isDeadline ? '_dd' : ''}`,
        clubId: club.id,
        weeklySalary: salaryBase,
        goalBonus: Math.round(salaryBase * 0.24),
        years: club.tier <= 2 ? 3 : 2,
        suggestedJersey,
        role,
        expiresInWeeks: isDeadline ? 1 : 4,
        isMajorUnveiling: club.tier <= 2 || club.prestige >= 82,
        isDeadlineOffer: isDeadline,
        signingBonus: isDeadline ? Math.round(salaryBase * 8) : Math.round(salaryBase * 3),
        reason: isDeadline
          ? `⚡ عرض عاجل في اليوم الأخير من الميركاتو من ${club.name} بمكافأة توقيع فورية!`
          : club.tier === 1
            ? `إدارة ${club.name} ترى فيك نجم المستقبل وتستعد لتقديمك في حفل جماهيري حاشد!`
            : `يرغب مدرب ${club.name} في تعزيز تشكيلته الأساسية بك بعد مستوياتك اللافتة.`,
      };
    });

  return [
    ...state.offers
      .filter((o) => o.expiresInWeeks > 1)
      .map((o) => ({ ...o, expiresInWeeks: o.expiresInWeeks - 1 })),
    ...newOffers,
  ].slice(0, 4);
}

function buildSocialDilemma(state: CareerState, club: Club): SocialDilemmaEvent {
  const templates: Omit<SocialDilemmaEvent, 'id' | 'season' | 'week'>[] = [
    {
      title: 'مقطع تدريباتك يتصدر الترند!',
      platform: 'تيك توك',
      prompt: `انتشر مقطع لمهارتك في تدريبات ${club.shortName} وحصد عشرات الآلاف من المشاهدات. كيف تتفاعل مع الجمهور؟`,
      choices: [
        { id: 'humble', label: 'شكر الجماهير والفريق', description: '+2 ثقة مدرب · +متابعين ثابتين' },
        { id: 'bold', label: 'تحدي منافسي الدوري برسالة نارية', description: '+6 شهرة · +تفاعل ضخم · توتر بسيط' },
        { id: 'viral', label: 'ربط الفيديو براعٍ رياضي وإطلاق تحدٍ', description: '+عوائد رعاية · +متابعين كبار' },
      ],
    },
    {
      title: 'حوار ساخن على منصة إكس بعد الجولة',
      platform: 'منصة إكس',
      prompt: 'تساءل أحد المحللين عن قدرتك على الحسم في المباريات الكبرى تحت الضغط.',
      choices: [
        { id: 'humble', label: 'الرد بلباقة واحترام الرأي', description: '+سمعة احترافية · +3 علاقات صحفية' },
        { id: 'bold', label: 'إحصائياتي في الملعب هي من ترد!', description: '+5 شهرة · +35K متابع' },
        { id: 'viral', label: 'نشر لقطة أهدافك مع وسم ترويجي', description: '+رفع قيمة الرعاية · +20K متابع' },
      ],
    },
    {
      title: 'صور سيارتك وحياتك الفاخرة على إنستغرام',
      platform: 'إنستغرام',
      prompt: 'صوّرتك العدسات بجوار أسلوب حياتك خارج الملعب؛ الجماهير منقسمة بين الإعجاب والمطالبة بالتركيز الكروي.',
      choices: [
        { id: 'humble', label: 'نشر رسالة عن العمل الجاد والانضباط', description: '+4 ثقة مدرب · +شعبية' },
        { id: 'bold', label: 'النجاح داخل الملعب يثمر خارجه', description: '+4 شهرة · +25K متابع' },
        { id: 'viral', label: 'جلسة تصوير احترافية مع الرعاة', description: '+مكافأة مالية +15% تفاعل رعاة' },
      ],
    },
  ];
  const pick = templates[(state.season * 3 + state.week) % templates.length];
  return {
    id: `soc_dil_${state.season}_${state.week}`,
    season: state.season,
    week: state.week,
    ...pick,
  };
}

function buildBusinessChallenge(state: CareerState): BusinessChallengeEvent | null {
  const projects = state.properties.filter(
    (p) => p.owned && (p.buildType === 'commercial_shops' || p.buildType === 'restaurant' || p.buildType === 'private_pitch')
  );
  if (projects.length === 0) return null;
  const proj = projects[(state.season + state.week) % projects.length];
  const isRest = proj.buildType === 'restaurant';

  return {
    id: `biz_ev_${state.season}_${state.week}`,
    propertyId: proj.id,
    propertyName: proj.name,
    title: isRest ? `مناسبة جماهيرية في ${proj.name}` : `فرصة توسعة في ${proj.name}`,
    description: isRest
      ? 'يطلب منك مدير مطعمك إطلاق وجبة خاصة تحمل رقم قميصك ليلة المباراة الكبرى!'
      : 'عرض مستأجرون جدد استئجار واجهة إضافية في مشروعك التجاري بعائد أسبوعي أعلى.',
    options: [
      {
        id: 'invest',
        label: 'استثمار وتطوير ($18,000)',
        cost: 18000,
        weeklyIncomeDelta: 3200,
        fameDelta: 2,
        instantCash: 0,
        summary: 'ترفع دخل المشروع الأسبوعي +$3,200 وتزيد شعبيته',
      },
      {
        id: 'promo',
        label: 'حملة ترويجية بحضورك الإعلامي',
        cost: 0,
        weeklyIncomeDelta: 1400,
        fameDelta: 3,
        instantCash: 9500,
        summary: 'مبيعات فورية +$9,500 + ارتفاع الدخل الأسبوعي',
      },
      {
        id: 'safe',
        label: 'الإبقاء على الإدارة الهادئة الحالية',
        cost: 0,
        weeklyIncomeDelta: 400,
        fameDelta: 0,
        instantCash: 2500,
        summary: 'عائد مستقر بدون مخاطر أو مصاريف',
      },
    ],
  };
}

export function resolveSocialDilemma(
  state: CareerState,
  choiceId: 'humble' | 'bold' | 'viral'
): CareerState {
  if (!state.pendingSocialDilemma) return state;
  let trustDelta = 0;
  let fameDelta = 0;
  let followerGain = 0;
  let spDelta = 0;
  let pressDelta = 0;
  let cashGain = 0;
  let postSummary = '';

  if (choiceId === 'humble') {
    trustDelta = 4;
    fameDelta = 2;
    followerGain = 16000;
    pressDelta = 4;
    postSummary = `رد دبلوماسي محترم من ${state.profile.fullName} نال إشادة المدرب والإعلام.`;
  } else if (choiceId === 'bold') {
    trustDelta = -1;
    fameDelta = 5;
    followerGain = 42000;
    pressDelta = 2;
    postSummary = `${state.profile.fullName} يشعل مواقع التواصل بتصريح جريء واثق!`;
  } else {
    trustDelta = 1;
    fameDelta = 4;
    followerGain = 28000;
    spDelta = 0.09;
    cashGain = 18000;
    postSummary = `حملة تسويقية ناجحة ترفع جاذبية ${state.profile.fullName} للرعاة!`;
  }

  const nextMult = Number(Math.min(3.8, (state.sponsorMultiplier ?? 1) + spDelta).toFixed(2));
  const scaledSponsors =
    spDelta > 0
      ? state.sponsors.map((s) => ({
          ...s,
          weeklyIncome: Math.round(s.weeklyIncome * (1 + spDelta * 0.45)),
        }))
      : state.sponsors;

  return {
    ...state,
    pendingSocialDilemma: null,
    managerTrust: Math.min(100, Math.max(15, state.managerTrust + trustDelta)),
    pressMood: Math.min(100, Math.max(20, (state.pressMood ?? 65) + pressDelta)),
    fame: Math.min(100, state.fame + fameDelta),
    followers: state.followers + followerGain,
    bankBalance: state.bankBalance + cashGain,
    sponsorMultiplier: nextMult,
    sponsors: scaledSponsors,
    socialPosts: [
      {
        id: `soc_res_${Date.now()}`,
        author: state.profile.fullName,
        handle: '@official_star',
        content: postSummary,
        likes: 900 + state.fame * 70,
        season: state.season,
        week: state.week,
        isPlayerPost: true,
        photoTag: 'match' as const,
      },
      ...state.socialPosts,
    ].slice(0, 20),
  };
}

export function resolveBusinessEvent(
  state: CareerState,
  optionId: 'invest' | 'safe' | 'promo'
): CareerState {
  const ev = state.pendingBusinessEvent;
  if (!ev) return state;
  const chosen = ev.options.find((o) => o.id === optionId);
  if (!chosen || state.bankBalance < chosen.cost) return state;

  const updatedProps = state.properties.map((p) =>
    p.id === ev.propertyId
      ? { ...p, weeklyIncome: p.weeklyIncome + chosen.weeklyIncomeDelta }
      : p
  );

  const report: BusinessReportEntry = {
    id: `rep_${Date.now()}`,
    season: state.season,
    week: state.week,
    propertyName: ev.propertyName,
    revenue: chosen.instantCash - chosen.cost + chosen.weeklyIncomeDelta,
    note: `${chosen.label}: ${chosen.summary}`,
  };

  return {
    ...state,
    pendingBusinessEvent: null,
    bankBalance: state.bankBalance - chosen.cost + chosen.instantCash,
    fame: Math.min(100, state.fame + chosen.fameDelta),
    properties: updatedProps,
    businessReports: [report, ...(state.businessReports ?? [])].slice(0, 16),
  };
}

export function respondToRivalQuote(
  state: CareerState,
  rivalId: string,
  tone: 'respect' | 'challenge'
): CareerState {
  const club = getClubById(state.contract.clubId);
  const rivals = (state.rivals ?? []).map((r) => {
    if (r.id !== rivalId) return r;
    return {
      ...r,
      playerReplyTone: tone,
      latestQuote:
        tone === 'challenge'
          ? `«ردك الجريء زاد الإثارة! موعدنا داخل المستطيل الأخضر أمام ${club.shortName}!»`
          : `«أبادل نجم ${club.shortName} الاحترام، لكن الفوز في الملعب سيظل هدفنا الأول.»`,
    };
  });

  const target = (state.rivals ?? []).find((r) => r.id === rivalId);
  return {
    ...state,
    rivals,
    fame: Math.min(100, state.fame + (tone === 'challenge' ? 3 : 1)),
    followers: state.followers + (tone === 'challenge' ? 24000 : 8000),
    dressingRoomMorale: Math.min(100, state.dressingRoomMorale + (tone === 'challenge' ? 3 : 2)),
    news: target
      ? [
          {
            id: `riv_news_${Date.now()}`,
            outlet: 'صحيفة الديربي الرياضي',
            headline:
              tone === 'challenge'
                ? `${state.profile.fullName} يرد بتحدٍ ناري على منافسه المباشر ${target.name}!`
                : `روح رياضية عالية بين ${state.profile.fullName} و${target.name} قبل القمة`,
            summary: `تفاعلت الجماهير مع الحرب الكلامية بين نجم ${club.shortName} ومنافسه ${target.name} في سباق البطولة.`,
            season: state.season,
            week: state.week,
            category: 'مباريات' as const,
          },
          ...state.news,
        ].slice(0, 20)
      : state.news,
  };
}

export function mentorYouthChild(
  state: CareerState,
  childId: string,
  focus: 'technique' | 'mentality' | 'academy'
): CareerState {
  const club = getClubById(state.contract.clubId);
  const cost = focus === 'academy' ? 15000 : 0;
  if (state.bankBalance < cost) return state;

  let debutNewsHeadline: string | null = null;
  const nextChildren = state.family.children.map((ch) => {
    if (ch.id !== childId) return ch;
    const passionGain = focus === 'mentality' ? 9 : 6;
    const ratingGain = focus === 'academy' ? 4 : focus === 'technique' ? 3 : 2;
    const nextPassion = Math.min(100, ch.footballPassion + passionGain);
    const nextRating = Math.min(94, ch.youthRating + ratingGain);
    const nextTier =
      focus === 'academy'
        ? ch.academyTier === 'club_academy' || ch.age >= 15
          ? 'pro_youth'
          : 'club_academy'
        : ch.academyTier ?? 'neighborhood';
    const nextGoals = (ch.goals ?? 0) + (ch.age >= 10 ? 2 : 0);
    const proDebuted = ch.proDebuted || (ch.age >= 16 && nextRating >= 78);
    if (proDebuted && !ch.proDebuted) {
      debutNewsHeadline = `موهبة من سلالة الأساطير: ${ch.name} ابن ${state.profile.fullName} يظهر لأول مرة مع شباب ${club.shortName}!`;
    }
    return {
      ...ch,
      footballPassion: nextPassion,
      youthRating: nextRating,
      position: ch.position ?? state.profile.primaryPosition,
      academyTier: nextTier,
      academyClub: nextTier !== 'neighborhood' ? club.name : 'أكاديمية الحي',
      goals: nextGoals,
      mentalityNote:
        focus === 'mentality'
          ? 'عقلية بطل جاهزة للضغط الجماهيري'
          : focus === 'academy'
            ? `يتدرب في ${club.shortName}`
            : 'تحكم ممتاز بالكرة والتسديد',
      proDebuted,
    };
  });

  return {
    ...state,
    bankBalance: state.bankBalance - cost,
    family: {
      ...state.family,
      happiness: Math.min(100, state.family.happiness + 4),
      children: nextChildren,
    },
    news: debutNewsHeadline
      ? [
          {
            id: `son_debut_${Date.now()}`,
            outlet: 'مواهب المستقبل',
            headline: debutNewsHeadline as string,
            summary: `توريث الشغف الكروي يؤتي ثماره بتألق ${nextChildren.find((c) => c.id === childId)?.name} في صفوف الشباب.`,
            season: state.season,
            week: state.week,
            category: 'أسلوب الحياة' as const,
          },
          ...state.news,
        ].slice(0, 20)
      : state.news,
  };
}

export function createTransferPressEvent(state: CareerState, newClub: Club): PressConferencePrompt {
  return {
    id: `press_tr_${newClub.id}_${Date.now()}`,
    headline: `المؤتمر الصحفي لتقديم ${state.profile.fullName} في ${newClub.name}`,
    journalistQuestion: `انتقالك إلى ${newClub.name} حديث الشارع الرياضي اليوم! ما رسالتك للجماهير والمدرب الجديد بشأن طموحك والألقاب؟`,
    context: 'transfer',
  };
}

export function completeMatchAndAdvanceWeek(
  stateRaw: CareerState,
  summary: {
    opponentId: string;
    playerScore: number;
    opponentScore: number;
    playerGoals: number;
    playerAssists: number;
    matchRating: number;
    minutesPlayed: number;
    injuryWeeks?: number;
    yellowCards?: number;
    isNationalTeam?: boolean;
    isWorldCup?: boolean;
  }
): CareerState {
  const state = normalizeCareerState(stateRaw);
  const club = getClubById(state.contract.clubId);
  const opponent = getClubById(summary.opponentId);
  const currentFixture = getCurrentFixture(state);
  const diffMult = state.difficulty === 'easy' ? 1.4 : state.difficulty === 'medium' ? 1.0 : 0.68;

  // Compute OVR growth realistically
  const ratingBonus = Math.max(0, summary.matchRating - 5.8) * 9;
  const statBonus = summary.playerGoals * 6 + summary.playerAssists * 4;
  const ageFactor = state.profile.age <= 24 ? 1.15 : state.profile.age <= 29 ? 0.95 : 0.55;
  const rawProgressGain = Math.round((ratingBonus + statBonus + 6) * diffMult * ageFactor);

  let nextProgress = state.ovrProgress + rawProgressGain;
  let nextOvr = state.ovr;
  const attrs = { ...state.attributes };

  let ovrDelta = 0;
  while (nextProgress >= 100) {
    nextProgress -= 100;
    const ceiling = state.profile.age >= 33 ? 92 : 98;
    if (nextOvr < ceiling) {
      nextOvr += 1;
      ovrDelta += 1;
      attrs.shooting = Math.min(99, attrs.shooting + (summary.playerGoals > 0 ? 1 : 0));
      attrs.passing = Math.min(99, attrs.passing + (summary.playerAssists > 0 ? 1 : 0));
      attrs.dribbling = Math.min(99, attrs.dribbling + 1);
      attrs.pace = Math.min(99, attrs.pace + (state.profile.age < 28 ? 1 : 0));
    }
  }

  const passive = getWeeklyPassiveIncome(state);
  const goalBonusEarned = summary.playerGoals * state.contract.goalBonus;
  const weekIncome = state.contract.weeklySalary + goalBonusEarned + passive;

  const fameGain =
    (summary.matchRating >= 7.5 ? 2 : summary.matchRating >= 6.8 ? 1 : 0) +
    (summary.playerGoals >= 2 ? 2 : summary.playerGoals === 1 ? 1 : 0) +
    (club.tier === 1 ? 1 : 0);
  const nextFame = Math.min(100, state.fame + fameGain);
  const followerGain =
    Math.round((summary.playerGoals * 850 + summary.playerAssists * 450 + nextFame * 40) * (club.tier === 1 ? 2.5 : 1));

  const fatigueDrop = Math.round((summary.minutesPlayed / 90) * 18);
  const nextFitness = Math.min(100, Math.max(32, state.fitness - fatigueDrop + 12));
  const injuryTriggered =
    summary.injuryWeeks && summary.injuryWeeks > 0
      ? summary.injuryWeeks
      : nextFitness < 45 && Math.random() < 0.25
        ? 2
        : 0;

  // Update League Standings (league matches)
  const nextStandings = state.standings.map((row) => ({ ...row }));
  const playerRow = nextStandings.find((r) => r.clubId === club.id);
  const oppRow = nextStandings.find((r) => r.clubId === opponent.id);
  if (!summary.isNationalTeam && currentFixture.competition === 'league' && playerRow && oppRow) {
    playerRow.played += 1;
    oppRow.played += 1;
    playerRow.gf += summary.playerScore;
    playerRow.ga += summary.opponentScore;
    oppRow.gf += summary.opponentScore;
    oppRow.ga += summary.playerScore;
    if (summary.playerScore > summary.opponentScore) {
      playerRow.won += 1;
      playerRow.points += 3;
      oppRow.lost += 1;
    } else if (summary.playerScore < summary.opponentScore) {
      oppRow.won += 1;
      oppRow.points += 3;
      playerRow.lost += 1;
    } else {
      playerRow.drawn += 1;
      oppRow.drawn += 1;
      playerRow.points += 1;
      oppRow.points += 1;
    }
    nextStandings.forEach((row) => {
      if (row.clubId !== club.id && row.clubId !== opponent.id) {
        const c = getClubById(row.clubId);
        const roll = Math.random() * 100 + (c.ovr - 70);
        row.played += 1;
        if (roll > 60) {
          row.won += 1;
          row.points += 3;
          row.gf += 2;
          row.ga += 1;
        } else if (roll > 35) {
          row.drawn += 1;
          row.points += 1;
          row.gf += 1;
          row.ga += 1;
        } else {
          row.lost += 1;
          row.gf += 1;
          row.ga += 2;
        }
      }
    });
  }

  // Update Seasonal Stats & Schedule
  const prevSeasonStats = state.seasonStats ?? createEmptySeasonStats(state.season, club.tier);
  const updatedSeasonStats: SeasonStats = {
    ...prevSeasonStats,
    matches: prevSeasonStats.matches + 1,
    goals: prevSeasonStats.goals + summary.playerGoals,
    assists: prevSeasonStats.assists + summary.playerAssists,
    ratingSum: Number((prevSeasonStats.ratingSum + summary.matchRating).toFixed(2)),
    cleanSheets: prevSeasonStats.cleanSheets + (summary.opponentScore === 0 ? 1 : 0),
    yellowCards: prevSeasonStats.yellowCards + (summary.yellowCards ?? 0),
  };

  const nextTrophies = [...state.trophies];
  const nextNews = [...state.news];
  const nextMessages = [...state.agentMessages];

  // Domestic Cup progression
  if (!summary.isNationalTeam && currentFixture.competition === 'cup') {
    const wonCupMatch = summary.playerScore > summary.opponentScore;
    if (state.week === 5) {
      updatedSeasonStats.cupStage = wonCupMatch ? 'semi' : 'eliminated';
    } else if (state.week === 9) {
      updatedSeasonStats.cupStage = wonCupMatch ? 'final' : 'eliminated';
    } else if (state.week === 13) {
      if (wonCupMatch) {
        updatedSeasonStats.cupStage = 'won';
        nextTrophies.push({
          id: `tr_cup_${state.season}`,
          title: 'كأس البطولة الذهبي 🏆',
          season: state.season,
          clubName: club.name,
          type: 'cup',
        });
        nextNews.unshift({
          id: `cup_win_${Date.now()}`,
          outlet: 'شبكة الكأس الرياضية',
          headline: `${club.name} يتوّج بكأس البطولة الذهبي بقيادة ${state.profile.fullName}!`,
          summary: `انتصر ${club.name} في النهائي على ${opponent.shortName} (${summary.playerScore}-${summary.opponentScore}) ليضيف لقباً غالياً إلى الخزانة.`,
          season: state.season,
          week: state.week,
          category: 'مباريات',
        });
      } else {
        updatedSeasonStats.cupStage = 'eliminated';
      }
    }
  }

  // Continental Cup progression
  if (!summary.isNationalTeam && currentFixture.competition === 'continental') {
    const wonContMatch = summary.playerScore > summary.opponentScore;
    if (state.week === 10) {
      updatedSeasonStats.continentalStage = wonContMatch ? 'final' : 'eliminated';
    } else if (state.week === 14 && wonContMatch) {
      updatedSeasonStats.continentalStage = 'won';
      nextTrophies.push({
        id: `tr_cont_${state.season}`,
        title: 'دوري الأبطال القاري ⭐',
        season: state.season,
        clubName: club.name,
        type: 'continental',
      });
    }
  }

  // Update schedule result
  const updatedSchedule = (state.schedule ?? createInitialSchedule(club.id, state.season)).map((fx) =>
    fx.week === state.week
      ? {
          ...fx,
          played: true,
          resultText: `${summary.playerScore}-${summary.opponentScore}`,
        }
      : fx
  );

  // Update Rivals seasonal stats & H2H
  const updatedRivals = (state.rivals ?? generateRivalsForClub(club.id, state.profile.primaryPosition, nextOvr)).map((r) => {
    const gGain = Math.random() < 0.65 ? (r.ovr >= 82 ? 1 + (Math.random() < 0.3 ? 1 : 0) : 1) : 0;
    const aGain = Math.random() < 0.45 ? 1 : 0;
    const isH2H = !summary.isNationalTeam && r.clubId === opponent.id;
    return {
      ...r,
      seasonGoals: r.seasonGoals + gGain,
      seasonAssists: r.seasonAssists + aGain,
      seasonAvgRating: Number(
        Math.min(8.8, Math.max(6.4, r.seasonAvgRating * 0.85 + (6.6 + (r.ovr - 65) * 0.05) * 0.15)).toFixed(2)
      ),
      headToHeadWins: r.headToHeadWins + (isH2H && summary.playerScore > summary.opponentScore ? 1 : 0),
      headToHeadLosses: r.headToHeadLosses + (isH2H && summary.playerScore < summary.opponentScore ? 1 : 0),
    };
  });

  // Business reports for owned commercial properties
  const nextBusinessReports = [...(state.businessReports ?? [])];
  const ownedBusinesses = state.properties.filter(
    (p) => p.owned && p.weeklyIncome > 0 && (p.buildType === 'commercial_shops' || p.buildType === 'restaurant' || p.buildType === 'private_pitch')
  );
  ownedBusinesses.forEach((bp) => {
    nextBusinessReports.unshift({
      id: `brep_${bp.id}_s${state.season}w${state.week}`,
      season: state.season,
      week: state.week,
      propertyName: bp.name,
      revenue: bp.weeklyIncome,
      note: 'أرباح تشغيلية أسبوعية صافية أُضيفت لرصيدك',
    });
  });

  const totalMatches = state.totalMatches + 1;
  const totalGoals = state.totalGoals + summary.playerGoals;
  const totalAssists = state.totalAssists + summary.playerAssists;
  const avgRating = Number(
    ((state.avgRating * state.totalMatches + summary.matchRating) / totalMatches).toFixed(2)
  );

  const matchRecord: MatchResultSummary = {
    week: state.week,
    season: state.season,
    homeClubId: summary.isNationalTeam ? `nt_${state.profile.nationality}` : club.id,
    awayClubId: opponent.id,
    homeScore: summary.playerScore,
    awayScore: summary.opponentScore,
    competition: summary.isWorldCup
      ? 'كأس العالم 🏆'
      : summary.isNationalTeam
        ? 'تصفيات المنتخب الوطني'
        : currentFixture.competitionLabel,
    playerGoals: summary.playerGoals,
    playerAssists: summary.playerAssists,
    playerRating: summary.matchRating,
    minutesPlayed: summary.minutesPlayed,
    ovrDelta,
    isNationalTeam: summary.isNationalTeam,
    isWorldCup: summary.isWorldCup,
  };

  let nextWeek = state.week + 1;
  let nextSeason = state.season;
  let nextAge = state.profile.age;
  let nextContract = { ...state.contract };
  const nextFamily = {
    ...state.family,
    children: state.family.children.map((ch) => ({ ...ch })),
  };

  // National Team Call-up Check
  let nationalCalled = state.nationalTeamCalledUp;
  if (!nationalCalled && nextOvr >= 74) {
    nationalCalled = true;
    nextMessages.unshift({
      id: `nt_call_${state.season}_${state.week}`,
      sender: 'كريم المنصور (وكيل أعمالك)',
      title: `استدعاء رسمي لمنتخب ${state.profile.nationality}!`,
      body: `إنجاز كبير! أدرج مدرب منتخب ${state.profile.nationality} اسمك في القائمة الرسمية بعد وصول تقييمك إلى ${nextOvr}. استعد لتمثيل بلدك في التصفيات وكأس العالم!`,
      week: state.week,
      season: state.season,
      read: false,
      actionType: 'national_team',
    });
    nextNews.unshift({
      id: `news_nt_${Date.now()}`,
      outlet: 'بي إن سبورتس الإخبارية',
      headline: `رسمياً: استدعاء ${state.profile.fullName} لصفوف منتخب ${state.profile.nationality}`,
      summary: `تألق اللاعب ${state.profile.fullName} مع ${club.name} يفتح له أبواب المنتخب الوطني والمشاركة في البطولات العالمية.`,
      season: state.season,
      week: state.week,
      category: 'المنتخب',
    });
  }

  // World Cup Progression
  const natInfo = getNationalMatchInfo({ ...state, ovr: nextOvr, nationalTeamCalledUp: nationalCalled });
  let nextWorldCupStage: WorldCupStage = state.worldCupStage ?? 'none';
  let nextWorldCupsWon = state.worldCupsWon ?? 0;
  let wcFameBonus = 0;
  let wcFollowersBonus = 0;

  if (summary.isWorldCup) {
    const activeWcStage = natInfo.stage;
    const wonOrPenalties =
      summary.playerScore > summary.opponentScore ||
      (summary.playerScore === summary.opponentScore && summary.matchRating >= 6.8);

    if (activeWcStage === 'group') {
      nextWorldCupStage = summary.playerScore >= summary.opponentScore ? 'quarter' : 'none';
    } else if (activeWcStage === 'quarter') {
      nextWorldCupStage = wonOrPenalties ? 'semi' : 'none';
    } else if (activeWcStage === 'semi') {
      nextWorldCupStage = wonOrPenalties ? 'final' : 'none';
    } else if (activeWcStage === 'final') {
      nextWorldCupStage = 'none';
      if (wonOrPenalties) {
        nextWorldCupsWon += 1;
        wcFameBonus = 18;
        wcFollowersBonus = 500000;
        nextTrophies.push({
          id: `tr_wc_${state.season}_${state.week}`,
          title: 'بطل كأس العالم 🏆',
          season: state.season,
          clubName: `منتخب ${state.profile.nationality}`,
          type: 'international',
        });
      }
    }
  } else if (
    nationalCalled &&
    nextWorldCupStage === 'none' &&
    state.season >= 2 &&
    state.season % 2 === 0 &&
    nextWeek === 10
  ) {
    nextWorldCupStage = 'group';
  }

  if (summary.playerGoals >= 2 || summary.matchRating >= 8.5) {
    nextNews.unshift({
      id: `news_m_${state.season}_${state.week}`,
      outlet: 'صحيفة الكرة العالمية',
      headline: `${state.profile.fullName} يقود ${club.name} بتقييم ${summary.matchRating.toFixed(1)} أمام ${opponent.shortName}`,
      summary: `سجل ${summary.playerGoals} هدفاً وصنع ${summary.playerAssists} تمريرة حاسمة في عرض كروي مميز أثار إعجاب الجماهير والمحللين.`,
      season: state.season,
      week: state.week,
      category: 'مباريات',
    });
  }

  const nextPosts = [
    {
      id: `soc_m_${state.season}_${state.week}`,
      author: summary.matchRating >= 7.5 ? 'رابطة مشجعي ' + club.shortName : 'محلل تكتيكي',
      handle: summary.matchRating >= 7.5 ? '@ultras_club' : '@tactics_pro',
      content:
        summary.playerGoals > 0
          ? `هدف رائع من ${state.profile.fullName} أمام ${opponent.shortName}! اللاعب يتطور أسبوعاً بعد أسبوع (${nextOvr} OVR).`
          : `أداء ${state.profile.fullName} اليوم حصل على ${summary.matchRating.toFixed(1)}/10، ننتظر المزيد في الجولة القادمة.`,
      likes: Math.round(150 + nextFame * 42 + summary.playerGoals * 600),
      season: state.season,
      week: state.week,
      photoTag: 'match' as const,
    },
    ...state.socialPosts,
  ].slice(0, 18);

  // Season Rollover every 14 weeks + End-of-Season Individual & Team Awards
  let resetStandings = nextStandings;
  let nextSeasonAwards: SeasonAwardSummary | null = state.pendingSeasonAwards ?? null;
  let nextSeasonStats = updatedSeasonStats;
  let nextSchedule = updatedSchedule;
  let finalRivals = updatedRivals;
  let extraSeasonFame = 0;
  let extraSeasonSpMult = state.sponsorMultiplier ?? 1;
  const mvBefore = state.marketValue ?? computeMarketValue({
    ovr: state.ovr,
    profile: state.profile,
    fame: state.fame,
    trophiesCount: state.trophies.length,
  });

  if (nextWeek > 14) {
    nextWeek = 1;
    nextSeason += 1;
    nextAge += 1;
    nextContract.yearsRemaining = Math.max(0, nextContract.yearsRemaining - 1);

    const sorted = [...nextStandings].sort(
      (a, b) => b.points - a.points || b.gf - b.ga - (a.gf - a.ga)
    );
    const leagueChamp = sorted[0]?.clubId === club.id;
    const cupChamp = updatedSeasonStats.cupStage === 'won';
    const contChamp = updatedSeasonStats.continentalStage === 'won';

    if (leagueChamp) {
      nextTrophies.push({
        id: `tr_lg_${state.season}`,
        title: `بطل ${club.leagueName}`,
        season: state.season,
        clubName: club.name,
        type: 'league',
      });
    }

    const playerSeasonAvg =
      updatedSeasonStats.matches > 0
        ? Number((updatedSeasonStats.ratingSum / updatedSeasonStats.matches).toFixed(2))
        : avgRating;

    const topRivalScorer = [...updatedRivals].sort((a, b) => b.seasonGoals - a.seasonGoals)[0];
    const topRivalAssister = [...updatedRivals].sort((a, b) => b.seasonAssists - a.seasonAssists)[0];
    const topRivalRated = [...updatedRivals].sort((a, b) => b.seasonAvgRating - a.seasonAvgRating)[0];

    const playerTopScorer = updatedSeasonStats.goals >= (topRivalScorer?.seasonGoals ?? 5);
    const playerTopPlaymaker = updatedSeasonStats.assists >= (topRivalAssister?.seasonAssists ?? 4);
    const playerBestOfSeason =
      playerSeasonAvg >= (topRivalRated?.seasonAvgRating ?? 7.4) && updatedSeasonStats.matches >= 5;
    const playerYoungBest = state.profile.age <= 21 && playerSeasonAvg >= 7.1;

    const wonAwards: string[] = [];
    if (leagueChamp) wonAwards.push(`بطل ${club.leagueName}`);
    if (cupChamp) wonAwards.push('كأس البطولة الذهبي 🏆');
    if (contChamp) wonAwards.push('دوري الأبطال القاري ⭐');

    if (playerTopScorer && updatedSeasonStats.goals >= 4) {
      wonAwards.push('هداف الموسم (الحذاء الذهبي) 👟');
      nextTrophies.push({
        id: `tr_gboot_${state.season}`,
        title: 'هداف الموسم (الحذاء الذهبي)',
        season: state.season,
        clubName: club.name,
        type: 'individual',
      });
    }
    if (playerTopPlaymaker && updatedSeasonStats.assists >= 3) {
      wonAwards.push('أفضل صانع ألعاب 🎯');
      nextTrophies.push({
        id: `tr_assist_${state.season}`,
        title: 'أفضل صانع ألعاب في الدوري',
        season: state.season,
        clubName: club.name,
        type: 'individual',
      });
    }
    if (playerBestOfSeason) {
      wonAwards.push('أفضل لاعب في الموسم ⭐');
      nextTrophies.push({
        id: `tr_pots_${state.season}`,
        title: 'أفضل لاعب في الموسم',
        season: state.season,
        clubName: club.name,
        type: 'individual',
      });
    }
    if (playerYoungBest) {
      wonAwards.push('أفضل لاعب صاعد 🌟');
      nextTrophies.push({
        id: `tr_young_${state.season}`,
        title: 'أفضل لاعب صاعد في الموسم',
        season: state.season,
        clubName: club.name,
        type: 'individual',
      });
    }

    extraSeasonFame = wonAwards.length * 4;
    const spBoost = Number((wonAwards.length * 0.06).toFixed(2));
    extraSeasonSpMult = Number(Math.min(3.8, extraSeasonSpMult + spBoost).toFixed(2));

    const mvAfter = computeMarketValue({
      ovr: nextOvr,
      profile: { age: nextAge },
      fame: Math.min(100, nextFame + extraSeasonFame),
      trophiesCount: nextTrophies.length,
      ballonDorsWon: state.ballonDorsWon,
      seasonGoals: updatedSeasonStats.goals,
    });

    nextSeasonAwards = {
      season: state.season,
      clubName: club.name,
      leagueChampion: leagueChamp,
      cupChampion: cupChamp,
      continentalChampion: contChamp,
      topScorer: playerTopScorer
        ? { name: state.profile.fullName, clubName: club.name, goals: updatedSeasonStats.goals, isPlayer: true }
        : {
            name: topRivalScorer?.name ?? 'فيكتور سيلفا',
            clubName: topRivalScorer ? getClubById(topRivalScorer.clubId).shortName : 'المنافس',
            goals: topRivalScorer?.seasonGoals ?? 9,
            isPlayer: false,
          },
      topPlaymaker: playerTopPlaymaker
        ? { name: state.profile.fullName, clubName: club.name, assists: updatedSeasonStats.assists, isPlayer: true }
        : {
            name: topRivalAssister?.name ?? 'طارق المالكي',
            clubName: topRivalAssister ? getClubById(topRivalAssister.clubId).shortName : 'المنافس',
            assists: topRivalAssister?.seasonAssists ?? 6,
            isPlayer: false,
          },
      playerOfSeason: playerBestOfSeason
        ? { name: state.profile.fullName, clubName: club.name, rating: playerSeasonAvg, isPlayer: true }
        : {
            name: topRivalRated?.name ?? 'لوكاس فينيسيوس',
            clubName: topRivalRated ? getClubById(topRivalRated.clubId).shortName : 'المنافس',
            rating: topRivalRated?.seasonAvgRating ?? 7.8,
            isPlayer: false,
          },
      youngPlayerOfSeason: playerYoungBest
        ? { name: state.profile.fullName, clubName: club.name, age: state.profile.age, isPlayer: true }
        : { name: 'سعد القحطاني', clubName: 'الشباب', age: 20, isPlayer: false },
      wonAwards,
      marketValueBefore: mvBefore,
      marketValueAfter: mvAfter,
      fameGain: extraSeasonFame,
      sponsorBoostDelta: spBoost,
    };

    // Age family & children with youth milestones
    nextFamily.children = nextFamily.children.map((ch) => {
      const grownAge = ch.age + 1;
      return {
        ...ch,
        age: grownAge,
        position: ch.position ?? state.profile.primaryPosition,
        academyTier:
          grownAge >= 14
            ? ch.academyTier ?? 'club_academy'
            : ch.academyTier ?? 'neighborhood',
        youthRating:
          grownAge >= 6
            ? Math.min(94, ch.youthRating + (ch.footballPassion > 65 ? 3 : 2))
            : ch.youthRating,
        goals: (ch.goals ?? 0) + (grownAge >= 9 ? 3 : 0),
      };
    });

    // Marriage milestone at age >= 22
    if (nextAge >= 22 && nextFamily.maritalStatus === 'single' && Math.random() < 0.72) {
      const spouseNames = ['سارة العتيبي', 'ليلى المنصور', 'نورة السبيعي', 'مريم الراشد'];
      nextFamily.maritalStatus = 'married';
      nextFamily.spouseName = spouseNames[nextSeason % spouseNames.length];
      nextFamily.marriageAge = nextAge;
      nextMessages.unshift({
        id: `fam_marry_${nextSeason}`,
        sender: 'حياتك الشخصية',
        title: 'زواج سعيد وبداية حياة عائلية مستقرة',
        body: `تهانينا! ارتبطت بـ ${nextFamily.spouseName} وستظهر الآن في منزلك ثلاثي الأبعاد لدعمك في مسيرتك الكروية.`,
        week: 1,
        season: nextSeason,
        read: false,
        actionType: 'family',
      });
    }

    // Child birth milestone (starts at age 6 for early engaging youth heritage!)
    if (nextFamily.maritalStatus === 'married' && nextFamily.children.length < 2 && nextAge >= 23 && Math.random() < 0.7) {
      const isBoy = nextFamily.children.length === 0;
      const childName = isBoy ? 'ريان' : 'جود';
      nextFamily.children.push({
        id: `child_${nextSeason}`,
        name: childName,
        age: 6,
        gender: isBoy ? 'boy' : 'girl',
        footballPassion: isBoy ? 84 : 52,
        youthRating: isBoy ? 64 : 52,
        position: state.profile.primaryPosition,
        academyTier: 'neighborhood',
        academyClub: 'أكاديمية الناشئين',
        goals: 4,
        mentalityNote: 'موهبة واعدة تعشق كرة القدم',
      });
      nextMessages.unshift({
        id: `fam_child_${nextSeason}`,
        sender: nextFamily.spouseName ?? 'العائلة',
        title: `انضمام النجم الصغير ${childName} إلى حياتكما`,
        body: `خبر سعيد! يكبر ${childName} في المنزل ويعشق متابعتك في الملاعب. يمكنك الآن توجيه موهبته كروياً!`,
        week: 1,
        season: nextSeason,
        read: false,
        actionType: 'family',
      });
    }

    resetStandings = createLeagueStandings(club.leagueId);
    nextSeasonStats = createEmptySeasonStats(nextSeason, club.tier);
    nextSchedule = createInitialSchedule(club.id, nextSeason);
    finalRivals = generateRivalsForClub(club.id, state.profile.primaryPosition, nextOvr);
    if (nextWorldCupStage !== 'none') nextWorldCupStage = 'none';
  }

  // Ballon d'Or Ceremony on season rollover
  let nextBallonDor: BallonDorEvent | null = state.pendingBallonDor ?? null;
  let nextBallonDorsWon = state.ballonDorsWon ?? 0;
  if (nextWeek === 1 && nextSeason > state.season) {
    const scoreIndex = nextOvr + avgRating * 2.2 + (nextTrophies.length - state.trophies.length) * 6;
    const wonAward = scoreIndex >= 103 || (nextOvr >= 86 && avgRating >= 8.0);
    const rank: 1 | 2 | 3 | 4 = wonAward ? 1 : scoreIndex >= 95 ? 2 : scoreIndex >= 88 ? 3 : 4;
    if (wonAward) {
      nextBallonDorsWon += 1;
      nextTrophies.push({
        id: `tr_bd_${state.season}`,
        title: 'الكرة الذهبية (Ballon d\'Or) 🏆',
        season: state.season,
        clubName: club.name,
        type: 'individual',
      });
    }
    nextBallonDor = {
      season: state.season,
      winnerName: wonAward ? state.profile.fullName : 'كيليان فينيسيوس',
      winnerClubName: wonAward ? club.name : 'ريال مدريد',
      playerRank: rank,
      wonAward,
      claimed: false,
    };
  }

  // Trigger Press Conference after matches, big performances, or rival clashes
  let nextPressEvent: PressConferencePrompt | null = state.pendingPressEvent ?? null;
  const wasRivalClash = finalRivals.some((r) => r.clubId === opponent.id);
  if (
    !nextBallonDor &&
    !nextPressEvent &&
    (totalMatches % 2 === 1 || summary.playerGoals >= 2 || summary.isWorldCup || wasRivalClash || currentFixture.isKnockout)
  ) {
    const questions: PressConferencePrompt[] = [
      {
        id: `press_${state.season}_${state.week}`,
        headline: `المؤتمر الصحفي بعد لقاء ${opponent.shortName}`,
        journalistQuestion:
          summary.playerGoals >= 1
            ? `سجلت أمام ${opponent.shortName} بتقييم ${summary.matchRating.toFixed(1)}! كيف ترد على من يتحدثون عن ضغط المباريات الحاسمة؟`
            : `تعليقك على أداء ${club.shortName} اليوم أمام ${opponent.shortName} وعلاقتك بخطط المدرب في الجولات القادمة؟`,
        context: summary.isWorldCup ? 'national_team' : wasRivalClash ? 'big_match' : 'post_match',
      },
      {
        id: `press_title_${state.season}_${state.week}`,
        headline: 'مقابلة إعلامية مباشرة — شبكة الرياضة العالمية',
        journalistQuestion: `الجماهير والصحافة يراقبون تطور أرقامك هذا الموسم في ${club.name}. هل تعدهم باللقب والجوائز الفردية؟`,
        context: 'title_race',
      },
    ];
    nextPressEvent = questions[totalMatches % questions.length];
  }

  // Social Dilemma & Business Challenge periodic triggers
  let nextSocialDilemma = state.pendingSocialDilemma ?? null;
  if (!nextSocialDilemma && nextWeek % 3 === 0) {
    nextSocialDilemma = buildSocialDilemma(state, club);
  }
  let nextBusinessEvent = state.pendingBusinessEvent ?? null;
  if (!nextBusinessEvent && nextWeek % 2 === 1) {
    nextBusinessEvent = buildBusinessChallenge(state);
  }

  const finalMarketValue = computeMarketValue({
    ovr: nextOvr,
    profile: { age: nextAge },
    fame: Math.min(100, nextFame + wcFameBonus + extraSeasonFame),
    trophiesCount: nextTrophies.length,
    ballonDorsWon: nextBallonDorsWon,
    seasonGoals: nextSeasonStats.goals,
  });

  let updatedState: CareerState = {
    ...state,
    profile: { ...state.profile, age: nextAge },
    attributes: attrs,
    ovr: nextOvr,
    ovrProgress: nextProgress,
    marketValue: finalMarketValue,
    fame: Math.min(100, nextFame + wcFameBonus + extraSeasonFame),
    followers: state.followers + followerGain + wcFollowersBonus,
    bankBalance: state.bankBalance + weekIncome,
    sponsorMultiplier: extraSeasonSpMult,
    season: nextSeason,
    week: nextWeek,
    totalMatches,
    totalGoals,
    totalAssists,
    avgRating,
    fitness: nextFitness,
    readiness: 60,
    injuryWeeksRemaining: injuryTriggered,
    managerTrust: Math.min(100, Math.max(20, state.managerTrust + (summary.matchRating >= 7 ? 3 : -2))),
    dressingRoomMorale: Math.min(
      100,
      Math.max(30, state.dressingRoomMorale + (summary.playerScore >= summary.opponentScore ? 2 : -1))
    ),
    nationalTeamCalledUp: nationalCalled,
    nationalCaps: state.nationalCaps + (summary.isNationalTeam ? 1 : 0),
    nationalGoals: state.nationalGoals + (summary.isNationalTeam ? summary.playerGoals : 0),
    worldCupStage: nextWorldCupStage,
    worldCupsWon: nextWorldCupsWon,
    ballonDorsWon: nextBallonDorsWon,
    pendingBallonDor: nextBallonDor,
    pendingPressEvent: nextPressEvent,
    pendingSeasonAwards: nextSeasonAwards,
    pendingSocialDilemma: nextSocialDilemma,
    pendingBusinessEvent: nextBusinessEvent,
    seasonStats: nextSeasonStats,
    schedule: nextSchedule,
    rivals: finalRivals,
    businessReports: nextBusinessReports.slice(0, 16),
    contract: nextContract,
    standings: resetStandings,
    recentMatches: [matchRecord, ...state.recentMatches].slice(0, 20),
    trophies: nextTrophies,
    news: nextNews.slice(0, 20),
    socialPosts: nextPosts,
    agentMessages: nextMessages.slice(0, 20),
    family: nextFamily,
    trainingDoneThisWeek: false,
  };

  // Transfer Windows & Deadline Day
  const windowState = isTransferWindowOpen(nextWeek, nextContract.yearsRemaining);
  if (windowState.open) {
    const newOffers = generateDynamicOffers(updatedState, windowState.isDeadlineDay);
    if (newOffers.length > updatedState.offers.length) {
      const top = newOffers[newOffers.length - 1];
      const offerClub = getClubById(top.clubId);
      const isFreeAgent = nextContract.yearsRemaining <= 0;
      updatedState.agentMessages = [
        {
          id: `msg_off_${Date.now()}`,
          sender: 'كريم المنصور (وكيل أعمالك)',
          title: windowState.isDeadlineDay
            ? `⚡ اليوم الأخير للميركاتو: عرض عاجل من ${offerClub.name}!`
            : isFreeAgent
              ? `انتهى عقدك! عرض انتقال حر من ${offerClub.name}`
              : `${windowState.reason === 'winter' ? 'الميركاتو الشتوي' : 'الميركاتو الصيفي'}: عرض من ${offerClub.name}`,
          body: windowState.isDeadlineDay
            ? `الساعات الأخيرة قبل إغلاق السوق! قدّم ${offerClub.name} عرضاً سريعاً براتب $${top.weeklySalary.toLocaleString()}/أسبوع + مكافأة توقيع $${(top.signingBonus ?? 0).toLocaleString()}!`
            : `سوق الانتقالات مفتوح الآن! تواصلت إدارة ${offerClub.name} للتفاوض معك براتب $${top.weeklySalary.toLocaleString()}/أسبوعياً.`,
          week: nextWeek,
          season: nextSeason,
          read: false,
          actionType: 'offer' as const,
          relatedId: top.id,
        },
        ...updatedState.agentMessages,
      ].slice(0, 20);
    }
    updatedState = { ...updatedState, offers: newOffers };
  } else {
    updatedState = { ...updatedState, offers: [] };
  }

  return updatedState;
}

export function resolveCeremonyOrPressAnswer(
  state: CareerState,
  tone: PressResponseTone
): CareerState {
  const isCeremony = Boolean(state.pendingBallonDor);
  const club = getClubById(state.contract.clubId);

  let trustDelta = 0;
  let moraleDelta = 0;
  let pressDelta = 0;
  let fameDelta = 0;
  let followerGain = 0;
  let sponsorBoostDelta = 0;
  let cashBonus = 0;
  let quoteText = '';

  if (tone === 'humble_team') {
    trustDelta = isCeremony ? 8 : 6;
    moraleDelta = 8;
    pressDelta = 5;
    fameDelta = 2;
    followerGain = 14000;
    sponsorBoostDelta = 0.04;
    quoteText = `«هذا النجاح يعود للمدرب وزملائي في ${club.name}، العمل الجماعي هو سر كل إنجاز.»`;
  } else if (tone === 'confident_star') {
    trustDelta = -1;
    moraleDelta = 3;
    pressDelta = 3;
    fameDelta = isCeremony ? 7 : 5;
    followerGain = isCeremony ? 85000 : 35000;
    sponsorBoostDelta = 0.08;
    quoteText = `«أؤمن بقدراتي، وما قدمته حتى الآن هو البداية فقط نحو المجد والجوائز الكبرى.»`;
  } else if (tone === 'sharp_fiery') {
    trustDelta = -4;
    moraleDelta = 7;
    pressDelta = -6;
    fameDelta = 6;
    followerGain = 52000;
    sponsorBoostDelta = 0.05;
    quoteText = `«لا ألتفت للانتقادات الرخيصة! من يشكك في قدراتي فليشاهد ما أفعله داخل الملعب!»`;
  } else {
    trustDelta = 3;
    moraleDelta = 3;
    pressDelta = 6;
    fameDelta = isCeremony ? 6 : 4;
    followerGain = 42000;
    sponsorBoostDelta = isCeremony ? 0.18 : 0.12;
    cashBonus = isCeremony ? 120000 : 35000;
    quoteText = `«أشكر جماهيرنا وشركاءنا الرعاة على دعمهم المستمر، معاً نصنع علامة رياضية عالمية.»`;
  }

  const nextMult = Number(Math.min(3.8, (state.sponsorMultiplier ?? 1) + sponsorBoostDelta).toFixed(2));
  const scaledSponsors = state.sponsors.map((s) => ({
    ...s,
    weeklyIncome: Math.round(s.weeklyIncome * (1 + sponsorBoostDelta * 0.5)),
    shootBonus: Math.round(s.shootBonus * (1 + sponsorBoostDelta * 0.5)),
  }));

  return {
    ...state,
    managerTrust: Math.min(100, Math.max(15, state.managerTrust + trustDelta)),
    dressingRoomMorale: Math.min(100, Math.max(20, state.dressingRoomMorale + moraleDelta)),
    pressMood: Math.min(100, Math.max(15, (state.pressMood ?? 65) + pressDelta)),
    fame: Math.min(100, state.fame + fameDelta),
    followers: state.followers + followerGain,
    bankBalance: state.bankBalance + cashBonus,
    sponsorMultiplier: nextMult,
    sponsors: scaledSponsors,
    pendingBallonDor: null,
    pendingPressEvent: null,
    news: [
      {
        id: `press_news_${Date.now()}`,
        outlet: isCeremony ? 'حفل الكرة الذهبية العالمي' : 'المؤتمر الصحفي الرسمي',
        headline: `${state.profile.fullName}: ${quoteText}`,
        summary: `تفاعل الإعلام وشركات الرعاية مع تصريحات النجم ${state.profile.fullName} (مضاعف الرعاية الآن ×${nextMult}).`,
        season: state.season,
        week: state.week,
        category: 'أسلوب الحياة' as const,
      },
      ...state.news,
    ].slice(0, 20),
  };
}
