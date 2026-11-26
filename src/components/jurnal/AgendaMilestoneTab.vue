<template>
  <div class="space-y-6">
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div>
        <h2 class="text-lg sm:text-xl font-bold text-slate-800 flex items-center gap-2">
          <span>Agenda &amp; Target Roadmap</span>
          <span class="text-xs px-2.5 py-0.5 rounded-full bg-teal-100 text-teal-800 font-semibold border border-teal-200">
            Diurutkan Deadline Terdekat
          </span>
        </h2>
        <p class="text-xs text-slate-500 mt-0.5">
          Milestones jangka panjang mingguan, bulanan, dan kuartalan R&D Growth Hacking beserta evaluasi kendala
        </p>
      </div>

      <div class="flex items-center gap-2.5 shrink-0 self-start sm:self-auto flex-wrap sm:flex-nowrap">
        <!-- Kalender Cepat: Navigasi Bulan & Tahun Agenda (< [Bulan Tahun] >) -->
        <div class="flex items-center bg-white border border-teal-200 rounded-xl shadow-micro overflow-hidden text-xs">
          <button
            @click="prevMonth"
            :disabled="activeYear === 2026 && activeMonth <= 6"
            type="button"
            class="px-2.5 py-2 hover:bg-teal-50 text-slate-500 hover:text-teal-700 transition-colors border-r border-teal-100 font-bold"
            :class="activeYear === 2026 && activeMonth <= 6 ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'"
            title="Bulan Sebelumnya (Mulai Juli 2026)"
          >
            &larr;
          </button>
          
          <select
            v-model="selectedMilestoneMonth"
            @change="handleMonthChange"
            class="px-2.5 py-2 font-bold text-teal-900 bg-transparent outline-none cursor-pointer text-xs"
            title="Pilih Keterangan Bulan Agenda"
          >
            <option v-for="m in calendarMonthOptions" :key="m.value" :value="m.value">
              {{ m.label }}
            </option>
          </select>

          <button
            @click="nextMonth"
            type="button"
            class="px-2.5 py-2 hover:bg-teal-50 text-slate-500 hover:text-teal-700 transition-colors cursor-pointer border-l border-teal-100 font-bold"
            title="Bulan Berikutnya"
          >
            &rarr;
          </button>
        </div>

        <button
          @click="openModal"
          class="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-700 hover:to-emerald-700 text-white shadow-soft transition-all active:scale-95 shrink-0 cursor-pointer"
        >
          <Plus class="w-4 h-4" />
          <span>Tambah Milestone</span>
        </button>
      </div>
    </div>

    <!-- Milestones List Sorted by Nearest Deadline -->
    <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
      <!-- Empty State if no milestones match selected month filter -->
      <div
        v-if="sortedMilestones.length === 0"
        class="col-span-full p-8 text-center rounded-2xl border border-dashed border-teal-200 bg-white/80 shadow-micro space-y-2"
      >
        <Calendar class="w-8 h-8 text-teal-500 mx-auto opacity-70" />
        <p class="text-sm font-bold text-slate-700">Tidak ada agenda milestone untuk bulan ini</p>
        <p class="text-xs text-slate-500 max-w-md mx-auto">
          Agenda dari bulan yang sudah lewat tidak ditampilkan pada bulan berjalan. Pilih opsi "Semua Bulan" untuk melihat riwayat atau klik "+ Tambah Milestone" untuk membuat agenda baru.
        </p>
      </div>

      <div
        v-for="item in sortedMilestones"
        :key="item.id"
        class="glass-card rounded-2xl p-5 border border-teal-100 shadow-soft flex flex-col justify-between hover:border-teal-300 transition-all duration-200"
        :class="item.status === 'Done' ? 'bg-emerald-50/20 border-emerald-200/90' : ''"
      >
        <div>
          <!-- Header: Category & Type Badge + Deadline Countdown -->
          <div class="flex items-center justify-between gap-2 mb-2.5">
            <div class="flex items-center gap-1.5">
              <span
                class="px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase border"
                :class="getLogFrameBadgeClass(item.category)"
              >
                {{ item.category }}
              </span>
              <span class="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-slate-100 text-slate-600">
                {{ item.type }}
              </span>
            </div>

            <!-- Deadline Badge -->
            <span
              class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold border"
              :class="getDeadlineBadgeClass(item.deadline)"
            >
              <Calendar class="w-3.5 h-3.5" />
              {{ formatDate(item.deadline) }} ({{ getDaysLeft(item.deadline) }})
            </span>
          </div>

          <!-- Title -->
          <h3 class="text-sm font-bold text-slate-800 leading-snug">
            {{ item.title }}
          </h3>

          <!-- Target Metric -->
          <p class="text-xs text-teal-700 font-semibold mt-1 flex items-center gap-1">
            <Target class="w-3.5 h-3.5 text-teal-600" />
            <span>Target: {{ item.targetMetric }}</span>
          </p>

          <!-- Attachments / Link Hasil Kerja Milestone -->
          <div v-if="getMilestoneLinks(item).length > 0" class="flex flex-wrap items-center gap-1.5 mt-2.5">
            <a
              v-for="(link, idx) in getMilestoneLinks(item)"
              :key="idx"
              :href="link.url"
              target="_blank"
              rel="noopener noreferrer"
              class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200/90 transition-all shadow-micro hover:shadow-soft group"
              :title="link.url"
            >
              <LinkIcon class="w-3.5 h-3.5 text-teal-600 group-hover:scale-110 transition-transform" />
              <span class="max-w-[180px] truncate">{{ link.title || 'Hasil Kerja' }}</span>
              <ExternalLink class="w-3 h-3 text-teal-500 opacity-70 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all" />
            </a>
          </div>

          <!-- Evaluation Notes Box (Kendala, Evaluasi, Kesimpulan) -->
          <div
            v-if="item.obstacle || item.evaluation || item.conclusion"
            class="mt-3 p-3 rounded-xl bg-slate-50/90 border border-slate-200 text-xs space-y-1.5"
          >
            <div v-if="item.obstacle" class="flex items-start gap-1.5 text-amber-800">
              <AlertTriangle class="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
              <p><strong class="font-bold text-amber-900">Kendala:</strong> {{ item.obstacle }}</p>
            </div>
            <div v-if="item.evaluation" class="flex items-start gap-1.5 text-indigo-800">
              <Search class="w-3.5 h-3.5 text-indigo-500 shrink-0 mt-0.5" />
              <p><strong class="font-bold text-indigo-900">Evaluasi:</strong> {{ item.evaluation }}</p>
            </div>
            <div v-if="item.conclusion" class="flex items-start gap-1.5 text-emerald-800">
              <CheckCircle2 class="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
              <p><strong class="font-bold text-emerald-900">Kesimpulan:</strong> {{ item.conclusion }}</p>
            </div>
          </div>
        </div>

        <!-- Progress Slider / Bar -->
        <div class="mt-4 pt-3 border-t border-teal-100/70">
          <div class="flex items-center justify-between text-xs mb-1.5">
            <span class="text-slate-500 font-medium">Progres Pencapaian</span>
            <div class="flex items-center gap-2">
              <input
                type="number"
                min="0"
                max="100"
                v-model.number="item.progressPercent"
                @change="handleProgressChange(item)"
                class="w-14 px-1.5 py-0.5 rounded border border-slate-200 text-right text-xs font-bold text-teal-800"
              />
              <span class="font-bold text-teal-800">%</span>
            </div>
          </div>

          <div class="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
            <div
              class="bg-gradient-to-r from-teal-500 to-emerald-500 h-2 rounded-full transition-all duration-500"
              :style="{ width: `${Math.min(item.progressPercent, 100)}%` }"
            ></div>
          </div>

          <!-- Bottom Actions -->
          <div class="flex items-center justify-between mt-3 text-xs flex-wrap gap-2">
            <button
              @click="handleStatusClick(item, $event)"
              class="font-semibold px-2 py-0.5 rounded text-[11px] transition-colors cursor-pointer"
              :class="item.status === 'Done' ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'"
            >
              {{ item.status === 'Done' ? '✅ Selesai' : '⏳ In Progress' }}
            </button>

            <div class="flex items-center gap-1.5">
              <!-- Evaluation Notes Button -->
              <button
                @click="openEvaluationModal(item)"
                class="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold transition-all border"
                :class="(item.obstacle || item.evaluation || item.conclusion)
                  ? 'text-indigo-700 bg-indigo-50 border-indigo-200 hover:bg-indigo-100'
                  : 'text-slate-500 hover:text-indigo-700 hover:bg-slate-50 border-slate-200'"
                title="Catat Kendala, Evaluasi & Kesimpulan"
              >
                <MessageSquare class="w-3 h-3 text-indigo-500" />
                <span>{{ (item.obstacle || item.evaluation || item.conclusion) ? 'Catatan Evaluasi' : '+ Catatan' }}</span>
              </button>

              <button
                @click="openAttachModal(item)"
                class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all border"
                :class="getMilestoneLinks(item).length > 0
                  ? 'text-teal-700 bg-teal-50 border-teal-200 hover:bg-teal-100'
                  : 'text-slate-500 hover:text-teal-700 hover:bg-teal-50 border-slate-200'"
                title="Lampirkan Link Hasil Kerja"
              >
                <Paperclip class="w-3 h-3" />
                <span>{{ getMilestoneLinks(item).length > 0 ? `${getMilestoneLinks(item).length} Link` : 'Attach Link' }}</span>
              </button>
              <button
                @click="deleteMilestone(item.id)"
                class="p-1 text-slate-400 hover:text-rose-600 transition-colors"
                title="Hapus Milestone"
              >
                <Trash2 class="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Create Milestone Modal -->
    <div v-if="isModalOpen" class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-fade-in">
      <div class="glass-panel rounded-2xl w-full max-w-md p-6 shadow-2xl border border-teal-100 max-h-[90vh] overflow-y-auto">
        <div class="flex items-center justify-between pb-3 border-b border-teal-100">
          <h3 class="text-base font-bold text-slate-800">Tambah Target Milestone</h3>
          <button @click="isModalOpen = false" class="p-1 rounded-lg text-slate-400 hover:text-slate-600">
            <X class="w-5 h-5" />
          </button>
        </div>

        <form @submit.prevent="handleCreateMilestone" class="mt-4 space-y-4">
          <div>
            <label class="block text-xs font-bold text-slate-700 uppercase mb-1">Judul Target</label>
            <input
              v-model="newMilestone.title"
              type="text"
              required
              placeholder="Contoh: Scaling Kampanye Wakaf ke Rp 100 Juta..."
              class="w-full px-3 py-2 rounded-xl border border-slate-200 focus:border-teal-500 text-xs sm:text-sm outline-none"
            />
          </div>

          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-bold text-slate-700 uppercase mb-1">Tipe Roadmap</label>
              <select v-model="newMilestone.type" class="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold outline-none">
                <option value="Weekly">Mingguan (Weekly)</option>
                <option value="Monthly">Bulanan (Monthly)</option>
                <option value="Quarterly">Kuartalan (Q4)</option>
              </select>
            </div>

            <div>
              <label class="block text-xs font-bold text-slate-700 uppercase mb-1">Kategori LogFrame</label>
              <select v-model="newMilestone.category" class="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold outline-none">
                <option value="GOAL">GOAL (Dampak)</option>
                <option value="OUTCOME">OUTCOME (Hasil)</option>
                <option value="OUTPUT">OUTPUT (Deliverable)</option>
                <option value="ACTIVITY">ACTIVITY (Taktis)</option>
              </select>
            </div>
          </div>

          <div>
            <label class="block text-xs font-bold text-slate-700 uppercase mb-1">Target Metrik / Key Result</label>
            <input
              v-model="newMilestone.targetMetric"
              type="text"
              required
              placeholder="Contoh: CPR < Rp 30.000 & 500 Donatur Baru"
              class="w-full px-3 py-2 rounded-xl border border-slate-200 focus:border-teal-500 text-xs outline-none"
            />
          </div>

          <div>
            <label class="block text-xs font-bold text-slate-700 uppercase mb-1">Deadline</label>
            <input
              v-model="newMilestone.deadline"
              type="date"
              required
              class="w-full px-3 py-2 rounded-xl border border-slate-200 focus:border-teal-500 text-xs font-semibold outline-none"
            />
          </div>

          <!-- Attach Deliverable Link (Optional) -->
          <div class="p-3 rounded-xl bg-teal-50/60 border border-teal-100 space-y-2">
            <div class="flex items-center justify-between">
              <label class="block text-xs font-bold text-slate-700 uppercase flex items-center gap-1.5">
                <Paperclip class="w-3.5 h-3.5 text-teal-600" />
                <span>Link Deliverable / Hasil Kerja</span>
              </label>
              <span class="text-[10px] text-teal-700 font-semibold bg-teal-100/80 px-2 py-0.5 rounded">
                Opsional
              </span>
            </div>

            <div class="space-y-2">
              <input
                v-model="newMilestone.workResultTitle"
                type="text"
                placeholder="Judul Link (misal: Live URL / Dokumen Integrasi CRM)"
                class="w-full px-3 py-1.5 rounded-lg border border-slate-200 focus:border-teal-500 text-xs outline-none"
              />
              <input
                v-model="newMilestone.workResultUrl"
                type="url"
                placeholder="https://drive.google.com/... atau https://..."
                class="w-full px-3 py-1.5 rounded-lg border border-slate-200 focus:border-teal-500 text-xs font-mono outline-none"
              />
            </div>
          </div>

          <div class="flex items-center justify-end gap-2 pt-3 border-t border-teal-100">
            <button
              type="button"
              @click="isModalOpen = false"
              class="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100"
            >
              Batal
            </button>
            <button
              type="submit"
              class="px-5 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-teal-600 to-emerald-600 text-white shadow-soft"
            >
              Simpan Milestone
            </button>
          </div>
        </form>
      </div>
    </div>

    <!-- Quick Attach Link Modal for Milestones -->
    <AttachLinkModal
      :is-open="isAttachModalOpen"
      :item="targetAttachMilestone"
      item-type="milestone"
      @close="closeAttachModal"
      @save="handleSaveAttachment"
    />

    <!-- Complete / Evaluation Modal for Milestones -->
    <CompleteMilestoneEvaluationModal
      :is-open="isEvaluationModalOpen"
      :milestone="targetEvaluationMilestone"
      @close="closeEvaluationModal"
      @complete="handleSaveEvaluation"
    />
  </div>
</template>

<script setup>
import { ref, computed } from 'vue';
import { useGrowthFlowStore } from '@/stores/growthFlowStore';
import { useConfetti } from '@/composables/useConfetti';
import {
  formatDate,
  LOGFRAME_TYPES,
  INDONESIAN_MONTHS,
  getCalendarMonthsStartingJuly2026
} from '@/utils/formatters';
import AttachLinkModal from './AttachLinkModal.vue';
import CompleteMilestoneEvaluationModal from './CompleteMilestoneEvaluationModal.vue';
import {
  Calendar,
  Target,
  Plus,
  Trash2,
  X,
  Paperclip,
  Link as LinkIcon,
  ExternalLink,
  AlertTriangle,
  Search,
  CheckCircle2,
  MessageSquare
} from 'lucide-vue-next';

const store = useGrowthFlowStore();
const { triggerConfetti } = useConfetti();

const now = new Date();
const activeYear = ref(now.getFullYear());
const activeMonth = ref(now.getMonth()); // 0-indexed

const selectedMilestoneMonth = ref('CURRENT');

const currentMonthName = computed(() => {
  return `${INDONESIAN_MONTHS[now.getMonth()]} ${now.getFullYear()}`;
});

// Opsi pilihan bulan kalender dinamis (Mulai Juli 2026 ke depan)
const calendarMonthOptions = computed(() => {
  const options = [
    { value: 'CURRENT', label: `Bulan Berjalan (${currentMonthName.value})` }
  ];

  const months = getCalendarMonthsStartingJuly2026(activeYear.value);
  months.forEach(m => {
    options.push({
      value: m.value,
      label: m.label
    });
  });

  options.push({ value: 'ALL', label: 'Semua Bulan (Mulai Juli 2026)' });
  return options;
});

function syncSelectedMonth() {
  if (activeYear.value === now.getFullYear() && activeMonth.value === now.getMonth()) {
    selectedMilestoneMonth.value = 'CURRENT';
  } else {
    selectedMilestoneMonth.value = `${activeYear.value}-${String(activeMonth.value + 1).padStart(2, '0')}`;
  }
}

function handleMonthChange() {
  if (selectedMilestoneMonth.value === 'CURRENT') {
    activeYear.value = now.getFullYear();
    activeMonth.value = now.getMonth();
  } else if (selectedMilestoneMonth.value === 'ALL') {
    // Biarkan activeYear dan activeMonth
  } else if (selectedMilestoneMonth.value) {
    const parts = selectedMilestoneMonth.value.split('-');
    if (parts.length >= 2) {
      activeYear.value = parseInt(parts[0], 10);
      activeMonth.value = parseInt(parts[1], 10) - 1;
    }
  }
}

function prevMonth() {
  // Batas minimal: Juli 2026
  if (activeYear.value === 2026 && activeMonth.value <= 6) {
    return;
  }
  if (activeMonth.value === 0) {
    activeMonth.value = 11;
    activeYear.value -= 1;
  } else {
    activeMonth.value -= 1;
  }
  syncSelectedMonth();
}

function nextMonth() {
  if (activeMonth.value === 11) {
    activeMonth.value = 0;
    activeYear.value += 1;
  } else {
    activeMonth.value += 1;
  }
  syncSelectedMonth();
}

const isModalOpen = ref(false);

const isAttachModalOpen = ref(false);
const targetAttachMilestone = ref(null);

const isEvaluationModalOpen = ref(false);
const targetEvaluationMilestone = ref(null);

const newMilestone = ref({
  title: '',
  type: 'Monthly',
  category: 'OUTCOME',
  targetMetric: '',
  deadline: new Date(Date.now() + 14 * 86400000).toISOString().split('T')[0],
  progressPercent: 0,
  status: 'In Progress',
  workResultTitle: '',
  workResultUrl: '',
  attachments: []
});

function getMilestoneLinks(item) {
  const links = [];
  if (Array.isArray(item.attachments)) {
    item.attachments.forEach(att => {
      if (att && att.url) {
        links.push({ title: att.title || 'Hasil Kerja', url: att.url });
      }
    });
  }
  if (item.workResultUrl && !links.some(l => l.url === item.workResultUrl)) {
    links.unshift({
      title: item.workResultTitle || 'Hasil Kerja',
      url: item.workResultUrl
    });
  }
  return links;
}

function openAttachModal(item) {
  targetAttachMilestone.value = { ...item };
  isAttachModalOpen.value = true;
}

function closeAttachModal() {
  isAttachModalOpen.value = false;
  targetAttachMilestone.value = null;
}

function handleSaveAttachment({ id, payload }) {
  store.updateMilestone(id, payload);
  closeAttachModal();
}

function openEvaluationModal(item) {
  targetEvaluationMilestone.value = { ...item };
  isEvaluationModalOpen.value = true;
}

function closeEvaluationModal() {
  isEvaluationModalOpen.value = false;
  targetEvaluationMilestone.value = null;
}

function handleSaveEvaluation({ milestoneId, obstacle, evaluation, conclusion }) {
  store.completeMilestoneWithEvaluation(milestoneId, { obstacle, evaluation, conclusion });
  closeEvaluationModal();
  triggerConfetti();
}

function handleProgressChange(item) {
  if (item.progressPercent >= 100 && item.status !== 'Done') {
    // Prompt evaluation modal before marking complete
    openEvaluationModal(item);
  } else {
    const nextStatus = (item.progressPercent < 100 && item.status === 'Done')
      ? 'In Progress'
      : item.status;
    store.updateMilestone(item.id, {
      progressPercent: Number(item.progressPercent) || 0,
      status: nextStatus
    });
  }
}

function handleStatusClick(item, event) {
  if (item.status === 'Done') {
    // Unmark to in-progress & simpan ke database
    const nextProgress = item.progressPercent >= 100 ? 90 : Number(item.progressPercent) || 0;
    store.updateMilestone(item.id, {
      status: 'In Progress',
      progressPercent: nextProgress
    });
  } else {
    // Open evaluation modal before completing
    openEvaluationModal(item);
  }
}

// Sort strictly by nearest deadline first and filter out past months when viewing active month
const sortedMilestones = computed(() => {
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth(); // 0-indexed

  let list = [...store.milestones];

  if (selectedMilestoneMonth.value === 'CURRENT') {
    // "Jangan tampilkan Agenda bulan yang sudah lewat di Agenda bulan yang sedang berjalan"
    list = list.filter(item => {
      if (!item.deadline) return true;
      const d = new Date(item.deadline);
      const itemYear = d.getFullYear();
      const itemMonth = d.getMonth();
      if (itemYear < currentYear) return false;
      if (itemYear === currentYear && itemMonth < currentMonth) return false;
      return true;
    });
  } else if (selectedMilestoneMonth.value !== 'ALL') {
    list = list.filter(item => {
      if (!item.deadline) return false;
      return item.deadline.startsWith(selectedMilestoneMonth.value);
    });
  }

  return list.sort((a, b) => {
    return new Date(a.deadline) - new Date(b.deadline);
  });
});

function getLogFrameBadgeClass(category) {
  const info = LOGFRAME_TYPES[category] || LOGFRAME_TYPES.OUTCOME;
  return `${info.badgeBg} ${info.badgeText} ${info.badgeBorder}`;
}

function getDaysLeft(dateStr) {
  const now = new Date();
  const target = new Date(dateStr);
  const diffTime = target - now;
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  if (diffDays < 0) return 'Lewat deadline';
  if (diffDays === 0) return 'Hari ini!';
  return `${diffDays} hari lagi`;
}

function getDeadlineBadgeClass(dateStr) {
  const now = new Date();
  const target = new Date(dateStr);
  const diffDays = Math.ceil((target - now) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) return 'bg-rose-50 text-rose-700 border-rose-200';
  if (diffDays <= 7) return 'bg-amber-50 text-amber-700 border-amber-200';
  return 'bg-teal-50 text-teal-700 border-teal-200';
}

function deleteMilestone(id) {
  if (confirm('Hapus milestone ini?')) {
    store.deleteMilestone(id);
  }
}

function openModal() {
  isModalOpen.value = true;
}

function handleCreateMilestone() {
  if (!newMilestone.value.title) return;

  let url = (newMilestone.value.workResultUrl || '').trim();
  if (url && !/^https?:\/\//i.test(url)) {
    url = 'https://' + url;
  }
  const title = (newMilestone.value.workResultTitle || '').trim();
  const attachments = url ? [{ title: title || 'Hasil Kerja', url }] : [];

  store.addMilestone({
    ...newMilestone.value,
    workResultUrl: url,
    workResultTitle: title,
    attachments
  });

  isModalOpen.value = false;
  newMilestone.value = {
    title: '',
    type: 'Monthly',
    category: 'OUTCOME',
    targetMetric: '',
    deadline: new Date(Date.now() + 14 * 86400000).toISOString().split('T')[0],
    progressPercent: 0,
    status: 'In Progress',
    workResultTitle: '',
    workResultUrl: '',
    attachments: []
  };
}
</script>
