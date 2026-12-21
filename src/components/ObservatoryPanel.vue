<script setup lang="ts">
import { computed } from "vue";
import { CATEGORY_META, type Post, type PostCategory } from "../data/posts";
import { catColor } from "../utils/categories";
import { useI18n } from "../i18n/vue";
import GlassPanel from "./GlassPanel.vue";

const REPO_URL = "https://github.com/Lucaka/astro-blog";
const STACK = ["Astro", "Vue", "Three.js", "Tailwind CSS"] as const;

const props = defineProps<{
  open: boolean;
  posts: Post[];
  galaxyCount: number;
}>();

const emit = defineEmits<{
  (e: "close"): void;
  (e: "reset"): void;
}>();

const t = useI18n();

const categories = computed(() => {
  const counts = new Map<PostCategory, number>();
  for (const post of props.posts) {
    counts.set(post.category, (counts.get(post.category) ?? 0) + 1);
  }
  return (Object.keys(CATEGORY_META) as PostCategory[])
    .map((category) => ({
      category,
      label: CATEGORY_META[category].label,
      color: catColor(category),
      count: counts.get(category) ?? 0,
    }))
    .filter((row) => row.count > 0);
});
</script>

<template>
  <GlassPanel
    :open="open"
    :label="t('observatory.title')"
    :close-label="t('observatory.close')"
    @close="emit('close')"
  >
    <h2 class="mt-1 mb-4 text-xl font-bold">{{ t("observatory.title") }}</h2>

    <dl class="grid grid-cols-2 gap-3 text-reading">
      <div class="rounded-xl border border-line bg-fill px-3 py-2.5">
        <dt class="text-caption tracking-label text-ink-dim uppercase">
          {{ t("observatory.posts") }}
        </dt>
        <dd class="mt-1 font-mono text-xl text-ink">{{ posts.length }}</dd>
      </div>
      <div class="rounded-xl border border-line bg-fill px-3 py-2.5">
        <dt class="text-caption tracking-label text-ink-dim uppercase">
          {{ t("observatory.galaxies") }}
        </dt>
        <dd class="mt-1 font-mono text-xl text-ink">{{ galaxyCount }}</dd>
      </div>
    </dl>

    <h3
      class="mt-5 mb-2 text-sm font-semibold tracking-label text-ink-soft uppercase"
    >
      {{ t("observatory.categories") }}
    </h3>
    <ul class="flex flex-col gap-1.5">
      <li
        v-for="row in categories"
        :key="row.category"
        class="flex items-center justify-between gap-3 text-reading"
      >
        <span class="inline-flex items-center gap-2">
          <span
            class="size-2 rounded-full"
            :style="{ background: row.color }"
          ></span>
          {{ row.label }}
        </span>
        <span class="font-mono text-ink">{{ row.count }}</span>
      </li>
    </ul>

    <h3
      class="mt-5 mb-2 text-sm font-semibold tracking-label text-ink-soft uppercase"
    >
      {{ t("observatory.stack") }}
    </h3>
    <ul class="flex flex-wrap gap-1.5">
      <li
        v-for="name in STACK"
        :key="name"
        class="rounded-full border border-line bg-fill px-2.5 py-1 text-caption text-ink"
      >
        {{ name }}
      </li>
    </ul>

    <div class="mt-6 flex flex-wrap items-center gap-2">
      <a
        class="inline-flex min-h-11 items-center rounded-lg border border-line-strong bg-fill px-3.5 text-sm text-ink no-underline transition-colors duration-150 hover:bg-fill-strong focus-visible:bg-fill-strong"
        :href="REPO_URL"
        target="_blank"
        rel="noopener"
      >
        {{ t("observatory.repo") }}
      </a>
      <button
        type="button"
        class="inline-flex min-h-11 cursor-pointer items-center rounded-lg border border-line-strong bg-fill px-3.5 text-sm text-ink transition-colors duration-150 hover:bg-fill-strong focus-visible:bg-fill-strong"
        @click="emit('reset')"
      >
        {{ t("observatory.reset") }}
      </button>
    </div>
  </GlassPanel>
</template>
