import { defineStore } from 'pinia';
import {
  initialProfile,
  initialTasks,
  initialJournalLogs,
  initialMilestones,
  initialCampaigns,
  initialDonationPrograms,
  initialRdProductPrice,
  initialRdKpis
} from '@/utils/mockData';
import { calculateROI, calculateCPR } from '@/utils/formatters';
import { createClient } from '@supabase/supabase-js';
import { supabase as defaultSupabase } from '@/supabase';

const STORAGE_KEY = 'rnd_growthflow_v1';
const PENDING_SYNC_KEY = 'rnd_growthflow_pending_sync_v1';
const DB_MIGRATED_KEY = 'rnd_growthflow_db_migrated_v2';

function loadPendingSync() {
  const empty = {
    upserts: {
      profile: false,
      tasks: [],
      journalLogs: [],
      milestones: [],
      campaigns: [],
      donationPrograms: [],
      rdKpis: []
    },
    deletes: {
      tasks: [],
      journalLogs: [],
      milestones: [],
      campaigns: [],
      donationPrograms: []
    }
  };
  try {
    const raw = localStorage.getItem(PENDING_SYNC_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw);
    return {
      upserts: { ...empty.upserts, ...(parsed.upserts || {}) },
      deletes: { ...empty.deletes, ...(parsed.deletes || {}) }
    };
  } catch {
    return empty;
  }
}

function savePendingSync(pending) {
  try {
    localStorage.setItem(PENDING_SYNC_KEY, JSON.stringify(pending));
  } catch (e) {
    console.warn('Gagal simpan pendingSync:', e);
  }
}

function mapDbToTask(dbT) {
  return {
    id: dbT.id,
    title: dbT.title || '',
    category: String(dbT.category || 'OUTPUT').toUpperCase(),
    completed: Boolean(dbT.completed !== undefined ? dbT.completed : dbT.is_completed),
    estimatedHours: Number(dbT.estimated_hours ?? dbT.estimatedHours) || 1.0,
    priority: String(dbT.priority || 'MEDIUM').toUpperCase(),
    date: (dbT.due_date || dbT.date || new Date().toISOString().split('T')[0]).split('T')[0],
    notes: dbT.description !== undefined ? (dbT.description || '') : (dbT.notes || ''),
    obstacle: dbT.obstacle || '',
    evaluation: dbT.evaluation || '',
    conclusion: dbT.conclusion || '',
    workResultUrl: dbT.work_result_url || dbT.workResultUrl || '',
    workResultTitle: dbT.work_result_title || dbT.workResultTitle || '',
    attachments: Array.isArray(dbT.attachments) ? dbT.attachments : []
  };
}

function mapTaskToDb(t) {
  const completed = Boolean(t.completed);
  return {
    id: t.id,
    title: t.title || 'Tugas R&D',
    category: String(t.category || 'output').toLowerCase(),
    is_completed: completed,
    completed_at: completed ? (t.completedAt || new Date().toISOString()) : null,
    estimated_hours: Number(t.estimatedHours) || 1.0,
    priority: String(t.priority || 'medium').toLowerCase(),
    due_date: (t.date || new Date().toISOString().split('T')[0]).split('T')[0],
    description: t.notes || '',
    obstacle: t.obstacle || null,
    evaluation: t.evaluation || null,
    conclusion: t.conclusion || null,
    work_result_url: t.workResultUrl || null,
    work_result_title: t.workResultTitle || null,
    attachments: Array.isArray(t.attachments) ? t.attachments : [],
    updated_at: new Date().toISOString()
  };
}

function mapDbToMilestone(dbM) {
  return {
    id: dbM.id,
    title: dbM.title || '',
    deadline: (dbM.deadline || new Date().toISOString().split('T')[0]).split('T')[0],
    type: dbM.type || 'Monthly',
    category: String(dbM.category || 'OUTCOME').toUpperCase(),
    targetMetric: dbM.target_metric || dbM.targetMetric || '',
    progressPercent: Number(dbM.progress_percent ?? dbM.progressPercent) || 0,
    status: dbM.status || 'In Progress',
    obstacle: dbM.obstacle || '',
    evaluation: dbM.evaluation || '',
    conclusion: dbM.conclusion || '',
    workResultUrl: dbM.work_result_url || dbM.workResultUrl || '',
    workResultTitle: dbM.work_result_title || dbM.workResultTitle || '',
    attachments: Array.isArray(dbM.attachments) ? dbM.attachments : []
  };
}

function mapMilestoneToDb(m) {
  return {
    id: m.id,
    title: m.title || 'Milestone R&D',
    deadline: (m.deadline || new Date().toISOString().split('T')[0]).split('T')[0],
    type: ['Weekly', 'Monthly', 'Quarterly'].includes(m.type) ? m.type : 'Monthly',
    category: String(m.category || 'OUTCOME').toUpperCase(),
    target_metric: m.targetMetric || '-',
    progress_percent: Math.min(100, Math.max(0, Number(m.progressPercent) || 0)),
    status: ['In Progress', 'Done', 'Pending'].includes(m.status) ? m.status : 'In Progress',
    obstacle: m.obstacle || null,
    evaluation: m.evaluation || null,
    conclusion: m.conclusion || null,
    work_result_url: m.workResultUrl || null,
    work_result_title: m.workResultTitle || null,
    attachments: Array.isArray(m.attachments) ? m.attachments : []
  };
}

function mapDbToJournalLog(dbL) {
  return {
    id: dbL.id,
    date: (dbL.date || new Date().toISOString().split('T')[0]).split('T')[0],
    focus: dbL.focus || '',
    evaluation: dbL.evaluation || '',
    growthFindings: dbL.growth_findings ?? dbL.growthFindings ?? '',
    nextSteps: dbL.next_steps ?? dbL.nextSteps ?? ''
  };
}

function mapJournalLogToDb(l) {
  return {
    id: l.id,
    date: (l.date || new Date().toISOString().split('T')[0]).split('T')[0],
    focus: l.focus || '-',
    evaluation: l.evaluation || '-',
    growth_findings: l.growthFindings || '',
    next_steps: l.nextSteps || ''
  };
}

function mapDbToCampaign(c) {
  return {
    id: c.id,
    name: c.name || '',
    platform: c.platform || 'Meta Ads',
    stage: c.stage || 'TEST',
    adSpend: Number(c.ad_spend ?? c.adSpend) || 0,
    newDonors: Number(c.new_donors ?? c.newDonors) || 0,
    revenue: Number(c.revenue) || 0,
    hookType: c.hook_type ?? c.hookType ?? '',
    status: c.status || 'Active',
    startDate: (c.start_date || c.startDate || new Date().toISOString().split('T')[0]).split('T')[0],
    notes: c.notes || ''
  };
}

function mapCampaignToDb(c) {
  return {
    id: c.id,
    name: c.name || 'Kampanye R&D',
    platform: c.platform || 'Meta Ads',
    stage: ['TEST', 'SCALE_1', 'SCALE_2'].includes(c.stage) ? c.stage : 'TEST',
    ad_spend: Number(c.adSpend) || 0,
    new_donors: Math.round(Number(c.newDonors) || 0),
    revenue: Number(c.revenue) || 0,
    hook_type: c.hookType || '',
    status: ['Active', 'Paused', 'Graduated'].includes(c.status) ? c.status : 'Active',
    start_date: (c.startDate || new Date().toISOString().split('T')[0]).split('T')[0],
    notes: c.notes || ''
  };
}

function mapDbToDonationProgram(p) {
  return {
    id: p.id,
    name: p.name || '',
    category: p.category || 'Wakaf',
    targetAmount: Number(p.target_amount ?? p.targetAmount) || 0,
    realizedAmount: Number(p.realized_amount ?? p.realizedAmount) || 0,
    adSpend: Number(p.ad_spend ?? p.adSpend) || 0,
    newDonors: Number(p.new_donors ?? p.newDonors) || 0,
    status: p.status || 'Active',
    description: p.description || '',
    createdAt: p.created_at || p.createdAt
  };
}

function mapDonationProgramToDb(p) {
  return {
    id: p.id,
    name: p.name || 'Program Donasi',
    category: p.category || 'Wakaf',
    target_amount: Number(p.targetAmount) || 0,
    realized_amount: Number(p.realizedAmount) || 0,
    ad_spend: Number(p.adSpend) || 0,
    new_donors: Math.round(Number(p.newDonors) || 0),
    status: p.status || 'Active',
    description: p.description || ''
  };
}

function mapProfileToDb(profile, rdProductPrice) {
  return {
    id: 'default-user',
    full_name: profile.fullName || 'Sopianto Djahar',
    role: profile.role || 'R&D Digital Marketing',
    organization: profile.organization || 'Yayasan Khoirur Rooziqiin',
    tagline: profile.tagline || '',
    quarter_target: Number(profile.quarterTarget) || 450000000,
    work_capacity_hours_per_day: Number(profile.workCapacityHoursPerDay) || 8,
    work_days_per_week: Number(profile.workDaysPerWeek) || 3,
    foundation_address: profile.foundationAddress || '',
    foundation_contact: profile.foundationContact || '',
    telegram_bot_token: profile.telegramBotToken ? String(profile.telegramBotToken).trim() : '',
    telegram_admin_chat_id: profile.telegramAdminChatId ? String(profile.telegramAdminChatId).trim() : '',
    avatar_url: profile.avatarUrl || '',
    avatar_zoom: Number(profile.avatarZoom) || 100,
    avatar_x: Number(profile.avatarX) ?? 50,
    avatar_y: Number(profile.avatarY) ?? 50,
    rd_product_price: Number(rdProductPrice !== undefined ? rdProductPrice : profile.rdProductPrice) || 50000,
    updated_at: new Date().toISOString()
  };
}

function mapRdKpiToDb(kpi) {
  return {
    id: kpi.id,
    no: Number(kpi.no) || 1,
    metric: kpi.metric || '',
    target_kpi: kpi.targetKpi || '',
    has_product_price: Boolean(kpi.hasProductPrice),
    actual_target: Number(kpi.actualTarget) || 0,
    actual_target_formatted: kpi.actualTargetFormatted || '',
    current_value: Number(kpi.currentValue) || 0,
    current_value_formatted: kpi.currentValueFormatted || '',
    unit: kpi.unit || 'percent',
    status: kpi.status || 'optimal',
    funnel_phase: kpi.funnelPhase || null,
    actions: Array.isArray(kpi.actions) ? kpi.actions : [],
    updated_at: new Date().toISOString()
  };
}

/**
 * Mengurutkan daftar task/jurnal secara kronologis dari tanggal 1 hingga 30/31 (Ascending).
 * Memastikan data tersusun rapi per tanggal kalender dan tidak acak-acakan.
 */
export function sortTasksChronologically(taskList) {
  if (!Array.isArray(taskList)) return [];
  return [...taskList].sort((a, b) => {
    const rawDateA = a.date || a.due_date || '';
    const rawDateB = b.date || b.due_date || '';
    const dateA = String(rawDateA).split('T')[0];
    const dateB = String(rawDateB).split('T')[0];
    if (dateA !== dateB) {
      return dateA.localeCompare(dateB);
    }
    // Jika tanggal sama, urutkan stabil berdasarkan ID
    return String(a.id || '').localeCompare(String(b.id || ''));
  });
}

export const useGrowthFlowStore = defineStore('growthFlow', {
  state: () => {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        let profile = { ...initialProfile, ...(parsed.profile || {}) };
        profile.foundationAddress = parsed.profile?.foundationAddress || initialProfile.foundationAddress;
        profile.workDaysPerWeek = profile.workDaysPerWeek || 3;
        if (profile.fullName === 'Ustadz Rizky Syahputra') {
          profile = { ...initialProfile, ...profile, fullName: 'Sopianto Djahar' };
        }

        let donationPrograms = Array.isArray(parsed.donationPrograms)
          ? parsed.donationPrograms
          : [...initialDonationPrograms];

        if (donationPrograms.length > 0 && donationPrograms[0]?.name === 'Wakaf Sumur Air Bersih Pelosok') {
          donationPrograms = [...initialDonationPrograms];
        } else if (donationPrograms.length > 0) {
          const baseNames = ['zakat', 'wakaf', 'infaq & sedekah', 'wali asuh', 'program khusus (renovasi wudhu)'];
          const baseIds = ['prog-1', 'prog-2', 'prog-3', 'prog-4', 'prog-5'];
          const baseProgs = [];
          const customProgs = [];

          donationPrograms.forEach(p => {
            const isBase = baseIds.includes(p.id) || baseNames.includes((p.name || '').trim().toLowerCase());
            if (isBase) baseProgs.push(p);
            else customProgs.push(p);
          });

          if (customProgs.length > 0) {
            donationPrograms = [...baseProgs, ...customProgs];
          }
        }

        let tasks = Array.isArray(parsed.tasks)
          ? parsed.tasks.map(t => mapDbToTask(t))
          : sortTasksChronologically(initialTasks);
        tasks = sortTasksChronologically(tasks);

        let milestones = Array.isArray(parsed.milestones)
          ? parsed.milestones.map(m => mapDbToMilestone(m))
          : [...initialMilestones];

        let journalLogs = Array.isArray(parsed.journalLogs)
          ? parsed.journalLogs.map(l => mapDbToJournalLog(l))
          : [...initialJournalLogs];

        let rdKpis = [...initialRdKpis];
        if (Array.isArray(parsed.rdKpis) && parsed.rdKpis.length > 0) {
          rdKpis = initialRdKpis.map((init, idx) => {
            const found = parsed.rdKpis.find(k => k.id === init.id);
            return found ? { ...init, ...found, no: idx + 1 } : { ...init, no: idx + 1 };
          });
        }

        let campaigns = Array.isArray(parsed.campaigns)
          ? parsed.campaigns.map(c => {
              const mapped = mapDbToCampaign(c);
              if (mapped.name && mapped.name.includes('"')) {
                const match = mapped.name.match(/"([^"]+)"/);
                if (match) mapped.name = match[1].trim();
              } else if (mapped.name && mapped.name.includes(',')) {
                const parts = mapped.name.split(',');
                const candidate = parts.find(p => {
                  const clean = p.trim().replace(/^["']|["']$/g, '');
                  return clean.length > 3 && !/^\d{4}-\d{2}-\d{2}$/.test(clean) && isNaN(Number(clean)) && !clean.startsWith('active') && !clean.startsWith('actions:');
                });
                if (candidate) mapped.name = candidate.trim().replace(/^["']|["']$/g, '');
              }
              return mapped;
            })
          : [...initialCampaigns];

        return {
          profile: profile || initialProfile,
          tasks,
          journalLogs,
          milestones,
          campaigns,
          donationPrograms,
          rdProductPrice: parsed.rdProductPrice !== undefined ? parsed.rdProductPrice : initialRdProductPrice,
          rdKpis,
          activeTab: 'dashboard',
          currentDate: new Date().toISOString(),
          filterPeriod: 'q4-2026',
          selectedDonationMonth: 'current',
          searchQuery: '',
          isOffline: !navigator.onLine,
          dbSyncStatus: 'idle',
          lastSyncedAt: null,
          dbLastError: '',
          hasSavedLocalState: true
        };
      } catch (e) {
        console.error('Failed to parse saved state, using mock data:', e);
      }
    }

    return {
      profile: { ...initialProfile },
      tasks: sortTasksChronologically([...initialTasks]),
      journalLogs: [...initialJournalLogs],
      milestones: [...initialMilestones],
      campaigns: [...initialCampaigns],
      donationPrograms: [...initialDonationPrograms],
      rdProductPrice: initialRdProductPrice,
      rdKpis: [...initialRdKpis],
      activeTab: 'dashboard',
      currentDate: new Date().toISOString(),
      filterPeriod: 'q4-2026',
      selectedDonationMonth: 'current',
      searchQuery: '',
      isOffline: !navigator.onLine,
      dbSyncStatus: 'idle',
      lastSyncedAt: null,
      dbLastError: '',
      hasSavedLocalState: false
    };
  },

  getters: {
    donationMonthLabel: (state) => {
      const now = new Date();
      const monthNames = [
        'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
        'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
      ];
      if (!state.selectedDonationMonth || state.selectedDonationMonth === 'current') {
        return `${monthNames[now.getMonth()]} ${now.getFullYear()}`;
      }
      if (state.selectedDonationMonth === 'all') {
        return 'Semua Bulan (Akumulasi)';
      }
      const [year, month] = state.selectedDonationMonth.split('-');
      if (year && month) {
        const mIdx = parseInt(month, 10) - 1;
        return `${monthNames[mIdx] || month} ${year}`;
      }
      return state.selectedDonationMonth;
    },
    // Overall KPI Summary
    kpiSummary(state) {
      const totalAdSpend = state.donationPrograms.reduce((sum, p) => sum + (Number(p.adSpend) || 0), 0);
      const totalRevenue = state.donationPrograms.reduce((sum, p) => sum + (Number(p.realizedAmount) || 0), 0);
      const totalTarget = state.donationPrograms.reduce((sum, p) => sum + (Number(p.targetAmount) || 0), 0);
      const totalNewDonors = state.donationPrograms.reduce((sum, p) => sum + (Number(p.newDonors) || 0), 0);

      const overallROI = calculateROI(totalRevenue, totalAdSpend);
      const overallCPR = calculateCPR(totalAdSpend, totalNewDonors);
      const targetAchievementPercent = totalTarget > 0 ? (totalRevenue / totalTarget) * 100 : 0;
      const quarterAchievementPercent = (state.profile.quarterTarget || 1) > 0
        ? (totalRevenue / state.profile.quarterTarget) * 100
        : 0;

      // R&D Growth Marketing Standards
      const avgDonationValue = totalNewDonors > 0 ? Math.round(totalRevenue / totalNewDonors) : 0;
      const testCampaignsCount = state.campaigns.filter(c => c.stage === 'TEST').length;
      const scaleCampaignsCount = state.campaigns.filter(c => c.stage === 'SCALE_1' || c.stage === 'SCALE_2').length;
      const totalCampaignsCount = state.campaigns.length;
      const validationWinRate = totalCampaignsCount > 0 ? Math.round((scaleCampaignsCount / totalCampaignsCount) * 100) : 0;
      const landingPageConversionRate = 7.4;
      const ltvMultiplier = 4.8;
      const validationCycleDays = 4.5;

      return {
        totalAdSpend,
        totalRevenue,
        totalTarget,
        totalNewDonors,
        overallROI,
        overallCPR,
        targetAchievementPercent: Math.min(Math.round(targetAchievementPercent), 100),
        rawTargetAchievementPercent: targetAchievementPercent,
        quarterAchievementPercent: Math.min(Math.round(quarterAchievementPercent), 100),
        rawQuarterAchievementPercent: quarterAchievementPercent,
        avgDonationValue,
        testCampaignsCount,
        scaleCampaignsCount,
        totalCampaignsCount,
        validationWinRate,
        landingPageConversionRate,
        ltvMultiplier,
        validationCycleDays
      };
    },

    // Standar Baku KPI Ads (Lembar Kerja SOP Gambar Acuan)
    rdKpiList(state) {
      const price = Number(state.rdProductPrice) || 0;
      const desiredOrder = ['ctr', 'cpc', 'lc_to_lpv', 'cost_lpv', 'cpm', 'lpv_to_atc', 'atc_to_ic', 'cpr', 'closing_rate'];

      const list = [...(state.rdKpis || [])].sort((a, b) => {
        const idxA = desiredOrder.indexOf(a.id);
        const idxB = desiredOrder.indexOf(b.id);
        return (idxA !== -1 ? idxA : 99) - (idxB !== -1 ? idxB : 99);
      });

      return list.map((kpi, index) => {
        let actualTarget = kpi.actualTarget;
        let actualTargetFormatted = kpi.actualTargetFormatted;

        // Auto-recalculate dynamically based on formulas from Harga Jual
        if (kpi.id === 'cpc') {
          // 1% of Harga Jual
          actualTarget = Math.round(price * 0.01);
          actualTargetFormatted = `Rp${actualTarget.toLocaleString('id-ID')}`;
        } else if (kpi.id === 'cost_lpv') {
          // 2 - 3% of Harga Jual (menggunakan target 3%)
          actualTarget = Math.round(price * 0.03);
          actualTargetFormatted = `Rp${actualTarget.toLocaleString('id-ID')}`;
        } else if (kpi.id === 'cpm') {
          // Fixed 32 K Objective Sales
          actualTarget = 32000;
          actualTargetFormatted = 'Rp32.000';
        } else if (kpi.id === 'ctr') {
          // Fixed > 2%
          actualTarget = 2.0;
          actualTargetFormatted = '> 2%';
        } else if (kpi.id === 'cpr') {
          // 25% of Harga Jual
          actualTarget = Math.round(price * 0.25);
          actualTargetFormatted = `Rp${actualTarget.toLocaleString('id-ID')}`;
        } else if (kpi.id === 'closing_rate') {
          // Fixed 82%
          actualTarget = 82;
          actualTargetFormatted = '82%';
        } else if (kpi.id === 'lc_to_lpv') {
          // Fixed 80%
          actualTarget = 80;
          actualTargetFormatted = '80%';
        } else if (kpi.id === 'lpv_to_atc') {
          // Fixed 40%
          actualTarget = 40;
          actualTargetFormatted = '40%';
        } else if (kpi.id === 'atc_to_ic') {
          // Fixed 30%
          actualTarget = 30;
          actualTargetFormatted = '30%';
        }

        // Clean metric name matching user marking
        let cleanMetric = kpi.metric;
        if (kpi.id === 'cpc') cleanMetric = 'CPC';
        else if (kpi.id === 'cost_lpv') cleanMetric = 'Cost LPV';
        else if (kpi.id === 'ctr') cleanMetric = 'CTR';
        else if (kpi.id === 'cpr') cleanMetric = 'CPR';
        else if (kpi.id === 'closing_rate') cleanMetric = 'Closing Rate';
        else if (kpi.id === 'lc_to_lpv') cleanMetric = 'LC to LPV';
        else if (kpi.id === 'lpv_to_atc') cleanMetric = 'LPV to ATC';
        else if (kpi.id === 'atc_to_ic') cleanMetric = 'ATC to IC';

        return {
          ...kpi,
          no: index + 1,
          metric: cleanMetric,
          productPriceFormatted: kpi.hasProductPrice ? `Rp${price.toLocaleString('id-ID')}` : '',
          productPriceValue: kpi.hasProductPrice ? price : null,
          actualTarget,
          actualTargetFormatted
        };
      });
    },

    // Work Capacity Calculation (Kartu Kapasitas Kerja)
    workCapacity(state) {
      const maxHours = Number(state.profile.workCapacityHoursPerDay) || 8;
      const todayStr = new Date().toISOString().split('T')[0];
      const todayTasks = state.tasks.filter(t => t.date === todayStr || !t.date);
      
      const loggedHours = todayTasks
        .filter(t => t.completed)
        .reduce((sum, t) => sum + (Number(t.estimatedHours) || 0), 0);
        
      const pendingHours = todayTasks
        .filter(t => !t.completed)
        .reduce((sum, t) => sum + (Number(t.estimatedHours) || 0), 0);

      const remainingHours = Math.max(0, maxHours - loggedHours);
      const utilizationRate = maxHours > 0 ? Math.round((loggedHours / maxHours) * 100) : 0;

      let status = 'Terkendali';
      let statusColor = 'text-emerald-700 bg-emerald-50 border-emerald-200';
      if (utilizationRate > 100) {
        status = 'Kapasitas Penuh / Lembur';
        statusColor = 'text-rose-700 bg-rose-50 border-rose-200';
      } else if (utilizationRate >= 70) {
        status = 'Optimal (Zona Fokus)';
        statusColor = 'text-teal-700 bg-teal-50 border-teal-200';
      } else {
        status = 'Tersedia Kapasitas';
        statusColor = 'text-blue-700 bg-blue-50 border-blue-200';
      }

      const now = new Date();
      const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
      const daysRemainingInMonth = Math.max(0, lastDay - now.getDate());

      return {
        maxHours,
        loggedHours,
        pendingHours,
        remainingHours,
        utilizationRate,
        status,
        statusColor,
        daysRemainingInMonth,
        completedCount: todayTasks.filter(t => t.completed).length,
        totalTodayCount: todayTasks.length
      };
    },

    // Dynamic LogFrame Progress (automatically reacts to task checks)
    logFrameProgress(state) {
      const categories = ['GOAL', 'OUTCOME', 'OUTPUT', 'ACTIVITY'];
      const result = {};

      categories.forEach(cat => {
        const catTasks = state.tasks.filter(t => t.category === cat);
        const total = catTasks.length;
        const completed = catTasks.filter(t => t.completed).length;
        const percent = total > 0 ? Math.round((completed / total) * 100) : 0;

        result[cat] = {
          total,
          completed,
          percent,
          pending: total - completed
        };
      });

      return result;
    },

    // Ad Lab Campaigns grouped by Kanban stage
    campaignsByStage(state) {
      return {
        TEST: state.campaigns.filter(c => c.stage === 'TEST'),
        SCALE_1: state.campaigns.filter(c => c.stage === 'SCALE_1'),
        SCALE_2: state.campaigns.filter(c => c.stage === 'SCALE_2')
      };
    },

    // Recommendations for Scale-up (Crucial for report & strategic decision)
    // Ordered from HIGHEST ROI to LOWEST ROI
    scaleUpRecommendations(state) {
      const sorted = [...state.campaigns]
        .map(camp => {
          const roi = calculateROI(camp.revenue, camp.adSpend);
          const cpr = calculateCPR(camp.adSpend, camp.newDonors);
          let recommendation = 'Tahan / Evaluasi Ulang';
          let recBadge = 'bg-slate-100 text-slate-700 border-slate-200';
          let priorityScore = 1;

          if (roi >= 400 && cpr <= 50000) {
            recommendation = '🚀 Injeksi Skala Penuh (+50% Budget)';
            recBadge = 'bg-emerald-100 text-emerald-800 border-emerald-300 font-bold';
            priorityScore = 4;
          } else if (roi >= 250 && cpr <= 60000) {
            recommendation = '📈 Scale Bertahap (+25% Budget)';
            recBadge = 'bg-teal-100 text-teal-800 border-teal-300 font-semibold';
            priorityScore = 3;
          } else if (roi >= 100) {
            recommendation = '🔬 Optimasi Mikro-Kreatif';
            recBadge = 'bg-amber-100 text-amber-800 border-amber-300';
            priorityScore = 2;
          } else {
            recommendation = '🛑 Stop / Ganti Angle Hook';
            recBadge = 'bg-rose-100 text-rose-800 border-rose-300';
            priorityScore = 0;
          }

          return {
            ...camp,
            calculatedROI: roi,
            calculatedCPR: cpr,
            recommendation,
            recBadge,
            priorityScore
          };
        })
        .sort((a, b) => b.calculatedROI - a.calculatedROI);

      return sorted;
    }
  },

  actions: {
    getSupabaseClient() {
      if (this.profile?.supabaseUrl && this.profile?.supabaseAnonKey) {
        try {
          return createClient(this.profile.supabaseUrl, this.profile.supabaseAnonKey);
        } catch (e) {
          console.error('Failed to create custom Supabase client:', e);
        }
      }
      return defaultSupabase;
    },

    saveToStorage() {
      try {
        const payload = {
          profile: this.profile,
          tasks: this.tasks,
          journalLogs: this.journalLogs,
          milestones: this.milestones,
          campaigns: this.campaigns,
          donationPrograms: this.donationPrograms,
          rdProductPrice: this.rdProductPrice,
          rdKpis: this.rdKpis
        };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
        this.hasSavedLocalState = true;
      } catch (e) {
        console.error('Failed to save to local storage:', e);
      }
    },

    // Queue helpers untuk menjamin 100% perubahan user tersimpan ke database meski offline sementara
    _queueUpsert(entityKey, id = null) {
      const pending = loadPendingSync();
      if (entityKey === 'profile') {
        pending.upserts.profile = true;
      } else if (id && Array.isArray(pending.upserts[entityKey])) {
        if (!pending.upserts[entityKey].includes(id)) {
          pending.upserts[entityKey].push(id);
        }
        if (Array.isArray(pending.deletes[entityKey])) {
          pending.deletes[entityKey] = pending.deletes[entityKey].filter(x => x !== id);
        }
      }
      savePendingSync(pending);
    },

    _clearQueuedUpsert(entityKey, id = null) {
      const pending = loadPendingSync();
      if (entityKey === 'profile') {
        pending.upserts.profile = false;
      } else if (id && Array.isArray(pending.upserts[entityKey])) {
        pending.upserts[entityKey] = pending.upserts[entityKey].filter(x => x !== id);
      }
      savePendingSync(pending);
    },

    _queueDelete(entityKey, id) {
      const pending = loadPendingSync();
      if (Array.isArray(pending.deletes[entityKey]) && !pending.deletes[entityKey].includes(id)) {
        pending.deletes[entityKey].push(id);
      }
      if (Array.isArray(pending.upserts[entityKey])) {
        pending.upserts[entityKey] = pending.upserts[entityKey].filter(x => x !== id);
      }
      savePendingSync(pending);
    },

    _clearQueuedDelete(entityKey, id) {
      const pending = loadPendingSync();
      if (Array.isArray(pending.deletes[entityKey])) {
        pending.deletes[entityKey] = pending.deletes[entityKey].filter(x => x !== id);
      }
      savePendingSync(pending);
    },

    async _persistUpsert(tableName, entityKey, rowPayload, idForQueue = null) {
      this._queueUpsert(entityKey, idForQueue);
      const client = this.getSupabaseClient();
      if (!client) {
        this.dbSyncStatus = 'error';
        return false;
      }
      this.dbSyncStatus = 'syncing';
      try {
        const { error } = await client.from(tableName).upsert(rowPayload, { onConflict: 'id' });
        if (error) {
          console.error(`❌ Gagal simpan ke ${tableName}:`, error.message, error);
          this.dbSyncStatus = 'error';
          this.dbLastError = error.message;
          return false;
        }
        this._clearQueuedUpsert(entityKey, idForQueue);
        this.dbSyncStatus = 'synced';
        this.lastSyncedAt = new Date().toISOString();
        this.dbLastError = '';
        return true;
      } catch (e) {
        console.error(`❌ Exception simpan ke ${tableName}:`, e.message);
        this.dbSyncStatus = 'error';
        this.dbLastError = e.message;
        return false;
      }
    },

    async _persistDelete(tableName, entityKey, id) {
      this._queueDelete(entityKey, id);
      const client = this.getSupabaseClient();
      if (!client) {
        this.dbSyncStatus = 'error';
        return false;
      }
      this.dbSyncStatus = 'syncing';
      try {
        const { error } = await client.from(tableName).delete().eq('id', id);
        if (error) {
          console.error(`❌ Gagal hapus dari ${tableName}:`, error.message);
          this.dbSyncStatus = 'error';
          this.dbLastError = error.message;
          return false;
        }
        this._clearQueuedDelete(entityKey, id);
        this.dbSyncStatus = 'synced';
        this.lastSyncedAt = new Date().toISOString();
        this.dbLastError = '';
        return true;
      } catch (e) {
        console.error(`❌ Exception hapus dari ${tableName}:`, e.message);
        this.dbSyncStatus = 'error';
        this.dbLastError = e.message;
        return false;
      }
    },

    async flushPendingSync() {
      const client = this.getSupabaseClient();
      if (!client) return;
      const pending = loadPendingSync();

      // Flush deletes
      const deleteMap = [
        ['tasks', 'tasks'],
        ['journal_logs', 'journalLogs'],
        ['milestones', 'milestones'],
        ['campaigns', 'campaigns'],
        ['donation_programs', 'donationPrograms']
      ];
      for (const [tableName, entityKey] of deleteMap) {
        for (const id of [...(pending.deletes[entityKey] || [])]) {
          await this._persistDelete(tableName, entityKey, id);
        }
      }

      // Flush upserts
      if (pending.upserts.profile) {
        await this._persistUpsert('profiles', 'profile', mapProfileToDb(this.profile, this.rdProductPrice));
      }

      const upsertPairs = [
        ['tasks', 'tasks', this.tasks, mapTaskToDb],
        ['journal_logs', 'journalLogs', this.journalLogs, mapJournalLogToDb],
        ['milestones', 'milestones', this.milestones, mapMilestoneToDb],
        ['campaigns', 'campaigns', this.campaigns, mapCampaignToDb],
        ['donation_programs', 'donationPrograms', this.donationPrograms, mapDonationProgramToDb],
        ['rd_kpis', 'rdKpis', this.rdKpis, mapRdKpiToDb]
      ];

      for (const [tableName, entityKey, collection, mapper] of upsertPairs) {
        for (const id of [...(pending.upserts[entityKey] || [])]) {
          const item = (collection || []).find(x => x.id === id);
          if (item) {
            await this._persistUpsert(tableName, entityKey, mapper(item), id);
          } else {
            this._clearQueuedUpsert(entityKey, id);
          }
        }
      }
    },

    async pushAllLocalDataToSupabase() {
      const client = this.getSupabaseClient();
      if (!client) return;

      try {
        await client.from('profiles').upsert(mapProfileToDb(this.profile, this.rdProductPrice), { onConflict: 'id' });
        if (this.tasks.length > 0) {
          await client.from('tasks').upsert(this.tasks.map(mapTaskToDb), { onConflict: 'id' });
        }
        if (this.journalLogs.length > 0) {
          await client.from('journal_logs').upsert(this.journalLogs.map(mapJournalLogToDb), { onConflict: 'id' });
        }
        if (this.milestones.length > 0) {
          await client.from('milestones').upsert(this.milestones.map(mapMilestoneToDb), { onConflict: 'id' });
        }
        if (this.campaigns.length > 0) {
          await client.from('campaigns').upsert(this.campaigns.map(mapCampaignToDb), { onConflict: 'id' });
        }
        if (this.donationPrograms.length > 0) {
          await client.from('donation_programs').upsert(this.donationPrograms.map(mapDonationProgramToDb), { onConflict: 'id' });
        }
        if (this.rdKpis.length > 0) {
          await client.from('rd_kpis').upsert(this.rdKpis.map(mapRdKpiToDb), { onConflict: 'id' });
        }
      } catch (e) {
        console.warn('Warning saat migrasi awal ke Supabase:', e.message);
      }
    },

    async syncWithSupabase() {
      const client = this.getSupabaseClient();
      if (!client) return;

      this.dbSyncStatus = 'syncing';
      try {
        // 1. Kirim semua perubahan lokal yang sempat tertunda (offline / pending) terlebih dahulu
        await this.flushPendingSync();

        // 2. Migrasi satu kali untuk data user yang sebelumnya tersimpan di localStorage sebelum pembaruan DB sync penuh
        if (this.hasSavedLocalState && localStorage.getItem(DB_MIGRATED_KEY) !== 'true') {
          await this.pushAllLocalDataToSupabase();
          localStorage.setItem(DB_MIGRATED_KEY, 'true');
        }

        const pending = loadPendingSync();

        // 3. Fetch Profile
        const { data: dbProfile, error: profErr } = await client.from('profiles').select('*').limit(1).maybeSingle();
        if (!profErr && dbProfile && !pending.upserts.profile) {
          this.profile = {
            ...this.profile,
            fullName: dbProfile.full_name || this.profile.fullName,
            role: dbProfile.role || this.profile.role,
            organization: dbProfile.organization || this.profile.organization,
            tagline: dbProfile.tagline !== undefined ? dbProfile.tagline : this.profile.tagline,
            quarterTarget: Number(dbProfile.quarter_target) || this.profile.quarterTarget,
            workDaysPerWeek: Number(dbProfile.work_days_per_week) || this.profile.workDaysPerWeek,
            workCapacityHoursPerDay: Number(dbProfile.work_capacity_hours_per_day) || this.profile.workCapacityHoursPerDay,
            telegramBotToken: dbProfile.telegram_bot_token !== undefined ? dbProfile.telegram_bot_token : this.profile.telegramBotToken,
            telegramAdminChatId: dbProfile.telegram_admin_chat_id !== undefined ? dbProfile.telegram_admin_chat_id : this.profile.telegramAdminChatId,
            rdProductPrice: Number(dbProfile.rd_product_price) || this.profile.rdProductPrice,
            foundationAddress: dbProfile.foundation_address || this.profile.foundationAddress,
            foundationContact: dbProfile.foundation_contact || this.profile.foundationContact,
            avatarUrl: dbProfile.avatar_url || this.profile.avatarUrl,
            avatarZoom: dbProfile.avatar_zoom ?? this.profile.avatarZoom,
            avatarX: dbProfile.avatar_x ?? this.profile.avatarX,
            avatarY: dbProfile.avatar_y ?? this.profile.avatarY,
            isSupabaseConnected: true
          };
          if (dbProfile.rd_product_price !== undefined && dbProfile.rd_product_price !== null) {
            this.rdProductPrice = Number(dbProfile.rd_product_price) || this.rdProductPrice;
          }
        }

        // Helper merge 2 arah: tarik dari DB & dorong item lokal baru yang belum ada di DB
        const mergeCollection = async (tableName, entityKey, localList, dbRows, dbToLocal, localToDb) => {
          const pendingDeletes = new Set(pending.deletes[entityKey] || []);
          const pendingUpserts = new Set(pending.upserts[entityKey] || []);
          const dbIds = new Set((dbRows || []).map(r => r.id));

          // Item yang ada di DB -> map ke lokal (skip jika sedang menunggu dihapus lokal)
          const mergedMap = new Map();
          (dbRows || []).forEach(row => {
            if (!pendingDeletes.has(row.id)) {
              mergedMap.set(row.id, dbToLocal(row));
            }
          });

          // Pertahankan item lokal yang sedang menunggu upsert ATAU baru dibuat lokal dan belum masuk DB
          const toPushToDb = [];
          (localList || []).forEach(localItem => {
            if (pendingDeletes.has(localItem.id)) return;
            if (pendingUpserts.has(localItem.id)) {
              mergedMap.set(localItem.id, localItem);
            } else if (!dbIds.has(localItem.id) && this.hasSavedLocalState) {
              mergedMap.set(localItem.id, localItem);
              toPushToDb.push(localItem);
            }
          });

          if (toPushToDb.length > 0) {
            await client.from(tableName).upsert(toPushToDb.map(localToDb), { onConflict: 'id' });
          }

          return Array.from(mergedMap.values());
        };

        // 4. Fetch & Sync Tasks
        const { data: dbTasks, error: taskErr } = await client.from('tasks').select('*');
        if (!taskErr && Array.isArray(dbTasks)) {
          if (dbTasks.length > 0 || this.hasSavedLocalState) {
            const mergedTasks = await mergeCollection('tasks', 'tasks', this.tasks, dbTasks, mapDbToTask, mapTaskToDb);
            this.tasks = sortTasksChronologically(mergedTasks);
          }
        }

        // 5. Fetch & Sync Journal Logs
        const { data: dbLogs, error: logErr } = await client.from('journal_logs').select('*').order('date', { ascending: false });
        if (!logErr && Array.isArray(dbLogs)) {
          if (dbLogs.length > 0 || this.hasSavedLocalState) {
            const mergedLogs = await mergeCollection('journal_logs', 'journalLogs', this.journalLogs, dbLogs, mapDbToJournalLog, mapJournalLogToDb);
            this.journalLogs = mergedLogs.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
          }
        }

        // 6. Fetch & Sync Milestones
        const { data: dbMilestones, error: mErr } = await client.from('milestones').select('*').order('deadline', { ascending: true });
        if (!mErr && Array.isArray(dbMilestones)) {
          if (dbMilestones.length > 0 || this.hasSavedLocalState) {
            const mergedMilestones = await mergeCollection('milestones', 'milestones', this.milestones, dbMilestones, mapDbToMilestone, mapMilestoneToDb);
            this.milestones = mergedMilestones.sort((a, b) => new Date(a.deadline || 0) - new Date(b.deadline || 0));
          }
        }

        // 7. Fetch & Sync Campaigns
        const { data: dbCampaigns, error: campErr } = await client.from('campaigns').select('*').order('created_at', { ascending: false });
        if (!campErr && Array.isArray(dbCampaigns)) {
          if (dbCampaigns.length > 0 || this.hasSavedLocalState) {
            this.campaigns = await mergeCollection('campaigns', 'campaigns', this.campaigns, dbCampaigns, mapDbToCampaign, mapCampaignToDb);
          }
        }

        // 8. Fetch & Sync Donation Programs
        const { data: dbPrograms, error: progErr } = await client.from('donation_programs').select('*').order('created_at', { ascending: true });
        if (!progErr && Array.isArray(dbPrograms)) {
          if (dbPrograms.length > 0 || this.hasSavedLocalState) {
            this.donationPrograms = await mergeCollection('donation_programs', 'donationPrograms', this.donationPrograms, dbPrograms, mapDbToDonationProgram, mapDonationProgramToDb);
          }
        }

        // 9. Fetch & Sync RD KPIs
        const { data: dbKpis, error: kpiErr } = await client.from('rd_kpis').select('*').order('no', { ascending: true });
        if (!kpiErr && Array.isArray(dbKpis) && dbKpis.length > 0) {
          this.rdKpis = dbKpis.map(k => ({
            id: k.id,
            no: k.no,
            metric: k.metric,
            targetKpi: k.target_kpi,
            hasProductPrice: Boolean(k.has_product_price),
            actualTarget: Number(k.actual_target) || 0,
            actualTargetFormatted: k.actual_target_formatted || '',
            currentValue: Number(k.current_value) || 0,
            currentValueFormatted: k.current_value_formatted || '',
            unit: k.unit || 'percent',
            status: k.status || 'optimal',
            funnelPhase: k.funnel_phase || '',
            actions: Array.isArray(k.actions) ? k.actions : []
          }));
        }

        this.saveToStorage();
        this.dbSyncStatus = 'synced';
        this.lastSyncedAt = new Date().toISOString();
        this.dbLastError = '';
      } catch (e) {
        console.error('Error syncing with Supabase:', e);
        this.dbSyncStatus = 'error';
        this.dbLastError = e.message;
      }
    },

    setupRealtimeSubscription() {
      const client = this.getSupabaseClient();
      if (!client || this._realtimeSubscribed) return;

      try {
        // Sinkronkan otomatis ketika koneksi internet kembali online
        if (typeof window !== 'undefined' && !this._onlineListenerAttached) {
          window.addEventListener('online', () => {
            this.isOffline = false;
            this.syncWithSupabase();
          });
          window.addEventListener('offline', () => {
            this.isOffline = true;
          });
          this._onlineListenerAttached = true;
        }

        client
          .channel('realtime:rnd-growthflow')
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'donation_programs' },
            (payload) => {
              if (payload.eventType === 'INSERT') {
                const mapped = mapDbToDonationProgram(payload.new);
                if (!this.donationPrograms.some(p => p.id === mapped.id)) {
                  this.donationPrograms.push(mapped);
                  this.saveToStorage();
                }
              } else if (payload.eventType === 'UPDATE') {
                const mapped = mapDbToDonationProgram(payload.new);
                const idx = this.donationPrograms.findIndex(p => p.id === mapped.id);
                if (idx !== -1) {
                  this.donationPrograms[idx] = { ...this.donationPrograms[idx], ...mapped };
                  this.saveToStorage();
                } else {
                  this.syncWithSupabase();
                }
              } else if (payload.eventType === 'DELETE') {
                this.donationPrograms = this.donationPrograms.filter(p => p.id !== payload.old.id);
                this.saveToStorage();
              }
            }
          )
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'tasks' },
            (payload) => {
              if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
                const mapped = mapDbToTask(payload.new);
                const idx = this.tasks.findIndex(t => t.id === mapped.id);
                if (idx !== -1) this.tasks[idx] = mapped;
                else this.tasks.push(mapped);
                this.tasks = sortTasksChronologically(this.tasks);
                this.saveToStorage();
              } else if (payload.eventType === 'DELETE') {
                this.tasks = this.tasks.filter(t => t.id !== payload.old.id);
                this.saveToStorage();
              }
            }
          )
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'milestones' },
            (payload) => {
              if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
                const mapped = mapDbToMilestone(payload.new);
                const idx = this.milestones.findIndex(m => m.id === mapped.id);
                if (idx !== -1) this.milestones[idx] = mapped;
                else this.milestones.push(mapped);
                this.saveToStorage();
              } else if (payload.eventType === 'DELETE') {
                this.milestones = this.milestones.filter(m => m.id !== payload.old.id);
                this.saveToStorage();
              }
            }
          )
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'journal_logs' },
            (payload) => {
              if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
                const mapped = mapDbToJournalLog(payload.new);
                const idx = this.journalLogs.findIndex(l => l.id === mapped.id);
                if (idx !== -1) this.journalLogs[idx] = mapped;
                else this.journalLogs.unshift(mapped);
                this.saveToStorage();
              } else if (payload.eventType === 'DELETE') {
                this.journalLogs = this.journalLogs.filter(l => l.id !== payload.old.id);
                this.saveToStorage();
              }
            }
          )
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'campaigns' },
            (payload) => {
              if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
                const mapped = mapDbToCampaign(payload.new);
                const idx = this.campaigns.findIndex(c => c.id === mapped.id);
                if (idx !== -1) this.campaigns[idx] = mapped;
                else this.campaigns.unshift(mapped);
                this.saveToStorage();
              } else if (payload.eventType === 'DELETE') {
                this.campaigns = this.campaigns.filter(c => c.id !== payload.old.id);
                this.saveToStorage();
              }
            }
          )
          .subscribe();

        this._realtimeSubscribed = true;
      } catch (e) {
        console.error('Failed to setup realtime subscription:', e);
      }
    },

    setActiveTab(tab) {
      this.activeTab = tab;
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },

    // Task Actions
    toggleTask(taskId) {
      const task = this.tasks.find(t => t.id === taskId);
      if (task) {
        task.completed = !task.completed;
        this.tasks = sortTasksChronologically(this.tasks);
        this.saveToStorage();

        const updatedTask = this.tasks.find(t => t.id === taskId);
        if (updatedTask) {
          this._persistUpsert('tasks', 'tasks', mapTaskToDb(updatedTask), taskId);
        }

        return task.completed;
      }
      return false;
    },

    completeTaskWithEvaluation(taskId, { obstacle = '', evaluation = '', conclusion = '', workResultUrl = '', workResultTitle = '', attachments = null } = {}) {
      const task = this.tasks.find(t => t.id === taskId);
      if (task) {
        task.completed = true;
        if (obstacle !== undefined && obstacle !== null) task.obstacle = obstacle;
        if (evaluation !== undefined && evaluation !== null) task.evaluation = evaluation;
        if (conclusion !== undefined && conclusion !== null) task.conclusion = conclusion;
        if (workResultUrl) task.workResultUrl = workResultUrl;
        if (workResultTitle) task.workResultTitle = workResultTitle;
        if (attachments && Array.isArray(attachments)) task.attachments = attachments;
        this.tasks = sortTasksChronologically(this.tasks);
        this.saveToStorage();

        const updatedTask = this.tasks.find(t => t.id === taskId);
        if (updatedTask) {
          this._persistUpsert('tasks', 'tasks', mapTaskToDb(updatedTask), taskId);
        }

        return true;
      }
      return false;
    },

    setWorkDaysPerWeek(days) {
      if (this.profile) {
        this.profile.workDaysPerWeek = Number(days) || 3;
        this.saveToStorage();
        this._persistUpsert('profiles', 'profile', mapProfileToDb(this.profile, this.rdProductPrice));
      }
    },

    addTask(taskData) {
      const newTask = {
        id: 'task-' + Date.now(),
        date: taskData.date || new Date().toISOString().split('T')[0],
        completed: false,
        estimatedHours: 1.0,
        priority: 'MEDIUM',
        category: 'OUTPUT',
        notes: '',
        obstacle: '',
        evaluation: '',
        conclusion: '',
        workResultUrl: '',
        workResultTitle: '',
        attachments: [],
        ...taskData
      };
      this.tasks.push(newTask);
      this.tasks = sortTasksChronologically(this.tasks);
      this.saveToStorage();

      this._persistUpsert('tasks', 'tasks', mapTaskToDb(newTask), newTask.id);
      return newTask;
    },

    updateTask(taskId, updates) {
      const idx = this.tasks.findIndex(t => t.id === taskId);
      if (idx !== -1) {
        const existing = this.tasks[idx];
        this.tasks[idx] = {
          ...existing,
          ...updates,
          attachments: updates.attachments !== undefined ? updates.attachments : (existing.attachments || [])
        };
        this.tasks = sortTasksChronologically(this.tasks);
        this.saveToStorage();

        // Penting: Ambil setelah sort menggunakan ID agar tidak salah index!
        const updatedTask = this.tasks.find(t => t.id === taskId);
        if (updatedTask) {
          this._persistUpsert('tasks', 'tasks', mapTaskToDb(updatedTask), taskId);
        }
      }
    },

    deleteTask(taskId) {
      this.tasks = this.tasks.filter(t => t.id !== taskId);
      this.saveToStorage();
      this._persistDelete('tasks', 'tasks', taskId);
    },

    // Journal Log Actions
    addJournalLog(logData) {
      const newLog = {
        id: 'log-' + Date.now(),
        date: new Date().toISOString().split('T')[0],
        focus: '',
        evaluation: '',
        growthFindings: '',
        nextSteps: '',
        ...logData
      };
      this.journalLogs.unshift(newLog);
      this.saveToStorage();

      this._persistUpsert('journal_logs', 'journalLogs', mapJournalLogToDb(newLog), newLog.id);
      return newLog;
    },

    updateJournalLog(logId, updates) {
      const idx = this.journalLogs.findIndex(l => l.id === logId);
      if (idx !== -1) {
        this.journalLogs[idx] = { ...this.journalLogs[idx], ...updates };
        this.saveToStorage();
        this._persistUpsert('journal_logs', 'journalLogs', mapJournalLogToDb(this.journalLogs[idx]), logId);
      }
    },

    deleteJournalLog(logId) {
      this.journalLogs = this.journalLogs.filter(l => l.id !== logId);
      this.saveToStorage();
      this._persistDelete('journal_logs', 'journalLogs', logId);
    },

    // Milestone Actions
    addMilestone(milestoneData) {
      const newM = {
        id: 'm-' + Date.now(),
        deadline: new Date(Date.now() + 14 * 86400000).toISOString().split('T')[0],
        progressPercent: 0,
        status: 'In Progress',
        type: 'Monthly',
        category: 'OUTCOME',
        obstacle: '',
        evaluation: '',
        conclusion: '',
        workResultUrl: '',
        workResultTitle: '',
        attachments: [],
        ...milestoneData
      };
      this.milestones.push(newM);
      this.saveToStorage();
      this._persistUpsert('milestones', 'milestones', mapMilestoneToDb(newM), newM.id);
      return newM;
    },

    updateMilestone(milestoneId, updates) {
      const idx = this.milestones.findIndex(m => m.id === milestoneId);
      if (idx !== -1) {
        const existing = this.milestones[idx];
        this.milestones[idx] = {
          ...existing,
          ...updates,
          attachments: updates.attachments !== undefined ? updates.attachments : (existing.attachments || [])
        };
        this.saveToStorage();
        this._persistUpsert('milestones', 'milestones', mapMilestoneToDb(this.milestones[idx]), milestoneId);
      }
    },

    completeMilestoneWithEvaluation(milestoneId, { obstacle = '', evaluation = '', conclusion = '' } = {}) {
      const m = this.milestones.find(item => item.id === milestoneId);
      if (m) {
        m.status = 'Done';
        m.progressPercent = 100;
        if (obstacle !== undefined && obstacle !== null) m.obstacle = obstacle;
        if (evaluation !== undefined && evaluation !== null) m.evaluation = evaluation;
        if (conclusion !== undefined && conclusion !== null) m.conclusion = conclusion;
        this.saveToStorage();
        this._persistUpsert('milestones', 'milestones', mapMilestoneToDb(m), milestoneId);
        return true;
      }
      return false;
    },

    deleteMilestone(milestoneId) {
      this.milestones = this.milestones.filter(m => m.id !== milestoneId);
      this.saveToStorage();
      this._persistDelete('milestones', 'milestones', milestoneId);
    },

    // Campaign Actions
    addCampaign(campaignData) {
      const newCamp = {
        id: 'camp-' + Date.now(),
        stage: 'TEST',
        platform: 'Meta Ads',
        status: 'Active',
        startDate: new Date().toISOString().split('T')[0],
        adSpend: 0,
        newDonors: 0,
        revenue: 0,
        hookType: '',
        notes: '',
        ...campaignData
      };
      this.campaigns.unshift(newCamp);
      this.saveToStorage();

      this._persistUpsert('campaigns', 'campaigns', mapCampaignToDb(newCamp), newCamp.id);
      return newCamp;
    },

    updateCampaign(campaignId, updates) {
      const idx = this.campaigns.findIndex(c => c.id === campaignId);
      if (idx !== -1) {
        this.campaigns[idx] = { ...this.campaigns[idx], ...updates };
        this.saveToStorage();
        this._persistUpsert('campaigns', 'campaigns', mapCampaignToDb(this.campaigns[idx]), campaignId);
      }
    },

    moveCampaignStage(campaignId, newStage) {
      const camp = this.campaigns.find(c => c.id === campaignId);
      if (camp) {
        camp.stage = newStage;
        this.saveToStorage();
        this._persistUpsert('campaigns', 'campaigns', mapCampaignToDb(camp), campaignId);
      }
    },

    deleteCampaign(campaignId) {
      this.campaigns = this.campaigns.filter(c => c.id !== campaignId);
      this.saveToStorage();
      this._persistDelete('campaigns', 'campaigns', campaignId);
    },

    // Donation Program Actions
    addDonationProgram(progData) {
      const newProg = {
        id: 'prog-' + Date.now(),
        category: 'Wakaf',
        targetAmount: 50000000,
        realizedAmount: 0,
        adSpend: 0,
        newDonors: 0,
        status: 'Active',
        description: '',
        ...progData
      };
      this.donationPrograms.push(newProg);
      this.saveToStorage();

      this._persistUpsert('donation_programs', 'donationPrograms', mapDonationProgramToDb(newProg), newProg.id);
      return newProg;
    },

    updateDonationProgram(progId, updates) {
      const idx = this.donationPrograms.findIndex(p => p.id === progId);
      if (idx !== -1) {
        this.donationPrograms[idx] = { ...this.donationPrograms[idx], ...updates };
        this.saveToStorage();
        this._persistUpsert('donation_programs', 'donationPrograms', mapDonationProgramToDb(this.donationPrograms[idx]), progId);
      }
    },

    deleteDonationProgram(progId) {
      this.donationPrograms = this.donationPrograms.filter(p => p.id !== progId);
      this.saveToStorage();
      this._persistDelete('donation_programs', 'donationPrograms', progId);
    },

    // Profile Actions
    updateProfile(newProfile) {
      this.profile = { ...this.profile, ...newProfile };
      this.saveToStorage();
      this._persistUpsert('profiles', 'profile', mapProfileToDb(this.profile, this.rdProductPrice));
    },

    // R&D KPI Actions
    setRdProductPrice(price) {
      this.rdProductPrice = Number(price) || 0;
      if (this.profile) {
        this.profile.rdProductPrice = this.rdProductPrice;
      }
      this.saveToStorage();
      this._persistUpsert('profiles', 'profile', mapProfileToDb(this.profile, this.rdProductPrice));
    },

    updateRdKpiAction(kpiId, updates) {
      const idx = this.rdKpis.findIndex(k => k.id === kpiId);
      if (idx !== -1) {
        this.rdKpis[idx] = { ...this.rdKpis[idx], ...updates };
        this.saveToStorage();
        this._persistUpsert('rd_kpis', 'rdKpis', mapRdKpiToDb(this.rdKpis[idx]), kpiId);
      }
    },

    // Reset to Mock Data
    resetToMockData() {
      this.profile = { ...initialProfile };
      this.tasks = sortTasksChronologically([...initialTasks]);
      this.journalLogs = [...initialJournalLogs];
      this.milestones = [...initialMilestones];
      this.campaigns = [...initialCampaigns];
      this.donationPrograms = [...initialDonationPrograms];
      this.rdProductPrice = initialRdProductPrice;
      this.rdKpis = [...initialRdKpis];
      this.saveToStorage();
      this.pushAllLocalDataToSupabase();
    },

    // Export/Import JSON
    exportDataJSON() {
      const data = {
        profile: this.profile,
        tasks: this.tasks,
        journalLogs: this.journalLogs,
        milestones: this.milestones,
        campaigns: this.campaigns,
        donationPrograms: this.donationPrograms,
        rdProductPrice: this.rdProductPrice,
        rdKpis: this.rdKpis,
        exportedAt: new Date().toISOString(),
        version: '1.0.0'
      };
      return JSON.stringify(data, null, 2);
    },

    importDataJSON(jsonStr) {
      try {
        const parsed = JSON.parse(jsonStr);
        if (parsed.profile) this.profile = parsed.profile;
        if (parsed.tasks) this.tasks = sortTasksChronologically(parsed.tasks);
        if (parsed.journalLogs) this.journalLogs = parsed.journalLogs;
        if (parsed.milestones) this.milestones = parsed.milestones;
        if (parsed.campaigns) this.campaigns = parsed.campaigns;
        if (parsed.donationPrograms) this.donationPrograms = parsed.donationPrograms;
        if (parsed.rdProductPrice !== undefined) this.rdProductPrice = parsed.rdProductPrice;
        if (parsed.rdKpis) this.rdKpis = parsed.rdKpis;
        this.saveToStorage();
        this.pushAllLocalDataToSupabase();
        return { success: true };
      } catch (err) {
        return { success: false, error: err.message };
      }
    }
  }
});
