<script setup lang="ts">
import { onBeforeUnmount, onMounted, reactive, ref, watch } from "vue";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";

import { createStarfield } from "../three/blackhole/starfield";
import { createNebula } from "../three/blackhole/nebula";
import { createGravityGrid } from "../three/blackhole/gravityGrid";
import { createAccretionDisk } from "../three/blackhole/accretionDisk";
import { createJets } from "../three/blackhole/jets";
import { LensingShader } from "../three/blackhole/lensingShader";
import {
  createDysonSphere,
  DYSON_CHARGE_TARGET,
} from "../three/blackhole/dysonSphere";
import { createEinsteinRing } from "../three/blackhole/einsteinRing";
import { createTidalDebris } from "../three/blackhole/tidalDebris";
import { createContentStars } from "../three/blackhole/contentStars";
import { createGalaxyImpostors } from "../three/blackhole/galaxyImpostors";
import { CATEGORY_META, type Post, type PostCategory } from "../data/posts";
import { postMeta, slugFromPostHash } from "../utils/posts";
import {
  partitionIntoGalaxies,
  findGalaxyOf,
  type Galaxy,
} from "../utils/galaxies";
import { provideI18n } from "../i18n/vue";
import type { Locale } from "../i18n/config";
import {
  QUALITY_PRESET,
  bloomStrength,
  loadGraphics,
  saveGraphics,
  detectQuality,
  webglAvailable,
  type QualityId,
} from "../utils/graphics";

import UniverseBreadcrumb from "./UniverseBreadcrumb.vue";
import PostListSidebar from "./PostListSidebar.vue";
import CategoryLegend from "./CategoryLegend.vue";
import HintToast from "./HintToast.vue";
import ExitChargePill from "./ExitChargePill.vue";
import GitHubLink from "./GitHubLink.vue";
import InfoGuide from "./InfoGuide.vue";
import StarTooltip from "./StarTooltip.vue";
import ReadingPanel from "./ReadingPanel.vue";
import QuickSearch from "./QuickSearch.vue";
import UniverseGate from "./UniverseGate.vue";
import GraphicsSettings from "./GraphicsSettings.vue";
import DysonChargeToast from "./DysonChargeToast.vue";
import ObservatoryPanel from "./ObservatoryPanel.vue";

// Post metadata comes from the Markdown content collection via index.astro,
// along with the active locale. Provide one locale-bound `t` to every child
// component in the island (breadcrumb, sidebar, guide, panels…).
const props = defineProps<{ posts: Post[]; locale: Locale }>();
const t = provideI18n(props.locale);

// Graphics gate + in-scene gear. Returning visitors (`entered`) skip the
// gate; the scene still builds with the saved preset.
const graphics = reactive(loadGraphics());
const detectedQuality = detectQuality();
const entered = ref(graphics.entered);
const loadProgress = ref(graphics.entered ? 8 : 0);
const loadStage = ref("");
const sceneReady = ref(false);
const webglOk = ref(true);
const fps = ref(0);
const throttled = ref(false);
const listFallback = ref(false);
const osReduced = ref(
  typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches,
);
let enterArmed = false;

function persistGraphics() {
  saveGraphics({
    quality: graphics.quality,
    bloom: graphics.bloom,
    autoLower: graphics.autoLower,
    reducedMotion: graphics.reducedMotion,
    entered: entered.value,
  });
}
function chooseQuality(id: QualityId) {
  graphics.quality = id;
  persistGraphics();
}
function chooseGateQuality(id: QualityId) {
  graphics.quality = id;
  graphics.bloom = id !== "saver";
  persistGraphics();
}
function enterUniverse() {
  if (!sceneReady.value) {
    enterArmed = true;
    return;
  }
  entered.value = true;
  graphics.entered = true;
  persistGraphics();
}
function usePostList() {
  listFallback.value = true;
  document.body.classList.add("universe-fallback");
  document.getElementById("universe-loading")?.remove();
  entered.value = true;
}
function onSearchFly(slug: string) {
  flyToStar(slug);
}
function onSearchOpen(post: Post) {
  flyToPostAndOpen(post);
}

// `?demo=N` appends N synthetic posts (client-side only) so the multi-galaxy
// group view and its transitions can be exercised before the real archive
// grows past one volume. Demo posts have no bodies — they only fill galaxies.
function makeDemoPosts(): Post[] {
  if (typeof window === "undefined") return [];
  const raw = new URLSearchParams(window.location.search).get("demo");
  if (raw === null) return [];
  const count = Math.min(400, Math.max(1, Number(raw) || 90));
  const categories = Object.keys(CATEGORY_META) as PostCategory[];
  return Array.from({ length: count }, (_, i) => ({
    slug: `demo-${i + 1}`,
    title: t("demo.title", { n: i + 1 }),
    date: `${2019 + Math.floor(i / 18)}.${String((i % 12) + 1).padStart(2, "0")}`,
    category: categories[i % categories.length],
    tags: ["demo"],
    summary: t("demo.summary"),
  }));
}

const allPosts: Post[] = [...props.posts, ...makeDemoPosts()];

// Semantic zoom: posts are chunked into galaxies of at most 40 stars each.
// Zooming far enough out swaps the black-hole scene for the "galaxy group"
// view, where every volume is a clickable impostor.
const galaxies = partitionIntoGalaxies(allPosts);
const activeGalaxy = ref<Galaxy>(
  galaxies[galaxies.length - 1] ?? {
    id: "galaxy-1",
    index: 1,
    era: "—",
    posts: [],
  },
);

// Which world the camera lives in; `to*` are the hyperspace-dip transitions.
// Mirrored into the template for the breadcrumb and hints.
const viewMode = ref<"galaxy" | "group" | "toGroup" | "toGalaxy">("galaxy");
const hoveredGalaxy = ref<Galaxy | null>(null);

// Overscroll-to-exit gesture: reaching the zoom wall shows a pill; wheeling
// further charges `exitProgress` toward 1 before the group view launches, so
// simply zooming out for an overview can never accidentally leave the galaxy.
const nearExitWall = ref(false);
const exitProgress = ref(0);

const container = ref<HTMLDivElement | null>(null);

// --- UI state (bound by the template) ------------------------------------
// The post currently under the cursor, and where to float its tooltip.
const hoveredPost = ref<Post | null>(null);
const hoverStyle = ref<{ left: string; top: string } | null>(null);
// The post whose reading panel is open (null = exploring), plus its
// server-rendered Markdown body (read from the hidden node by slug).
const selectedPost = ref<Post | null>(null);
const selectedHtml = ref("");
const observatoryOpen = ref(false);
const dysonChargeCount = ref(0);
const showDysonCharge = ref(false);

// Legend filter: empty set = show every category.
const activeCategories = ref<Set<PostCategory>>(new Set());

// First-visit hint, shown once then remembered in localStorage.
const showHint = ref(false);
const HINT_KEY = "universe-hint-seen";

// Bridges into the three.js world, assigned once the scene exists.
let flyToStar: (slug: string) => void = () => {};
let flyToPostAndOpen: (post: Post) => void = () => {};
let applyFilter: (categories: Set<PostCategory>) => void = () => {};
let requestGroupView: () => void = () => {};
let highlightStar: (slug: string | null) => void = () => {};
let resetDysonPlates: () => void = () => {};
let chargeToastTimer = 0;
let observatoryTimer = 0;

function flashDysonCharge(count: number) {
  dysonChargeCount.value = count;
  showDysonCharge.value = true;
  window.clearTimeout(chargeToastTimer);
  chargeToastTimer = window.setTimeout(() => {
    showDysonCharge.value = false;
  }, 2000);
}

function closeObservatory() {
  observatoryOpen.value = false;
}

function resetObservatory() {
  window.clearTimeout(observatoryTimer);
  resetDysonPlates();
  dysonChargeCount.value = 0;
  showDysonCharge.value = false;
  observatoryOpen.value = false;
}

// Sidebar hover/focus -> glow up the matching star in the scene. Stars from
// other galaxies simply aren't found, so the highlight is a no-op for them.
function hoverListPost(slug: string | null) {
  highlightStar(slug);
}
// Picking an entry keeps the universe feel: the camera flies to the star
// (diving across galaxies when needed) and the article opens on arrival.
function openFromList(post: Post) {
  highlightStar(null);
  flyToPostAndOpen(post);
}

// Breadcrumb "星系群" crumb: zoom out to the group view.
function openGroupView() {
  requestGroupView();
}

// --- Deep links: the reading panel lives in the URL ------------------------
// The panel is not a document navigation. Its history entry is a fragment on
// this same index page (`#post/<slug>`), so Back/Forward only open and close
// it. Pushing the standalone `/posts/<slug>/` path instead makes Astro's
// client router treat the later `popstate` as a cross-document traversal and
// swap the page — the Vue island remounts, the canvas is created again, and
// the camera, galaxy and zoom are gone.
//
// `UniverseHistoryGuard` (inline, before `<ClientRouter>`) owns that popstate.
// It runs before the router's listener — popstate listeners fire in
// registration order, so a later capture listener cannot stop the router —
// and dispatches `universe:history` for this island to apply.
type UniverseHistoryState = {
  universe?: string;
  index?: number;
  scrollX?: number;
  scrollY?: number;
};

function readUniverseSlug(state: unknown): string | null {
  if (!state || typeof state !== "object") return null;
  const slug = (state as UniverseHistoryState).universe;
  return typeof slug === "string" && slug ? slug : null;
}

function openPost(post: Post, pushHistory = true) {
  selectedHtml.value =
    document.getElementById(`post-body-${post.slug}`)?.innerHTML ?? "";
  selectedPost.value = post;
  if (!pushHistory || readUniverseSlug(history.state) === post.slug) return;
  const url = new URL(location.href);
  // The URL setter encodes the fragment once. Pre-encoding the slug would
  // turn a later non-ASCII id into `%25xx`.
  url.hash = `post/${post.slug}`;
  const prev = (history.state ?? {}) as UniverseHistoryState;
  // Keep the router's history index. A higher index here collides with the
  // next real navigation the router pushes from its own counter.
  history.pushState(
    {
      universe: post.slug,
      index: typeof prev.index === "number" ? prev.index : 0,
      scrollX: prev.scrollX ?? 0,
      scrollY: prev.scrollY ?? 0,
    },
    "",
    url,
  );
}

function historyBack(): Promise<void> {
  // After a view-transition traversal, `history.back()` can be ignored while
  // `navigation.back()` still moves the session history. The close button is a
  // user gesture, so the Navigation API accepts it.
  const nav = (
    window as Window & {
      navigation?: {
        canGoBack: boolean;
        back: () => { finished: Promise<void> };
      };
    }
  ).navigation;
  if (nav?.canGoBack) {
    return nav.back().finished.then(
      () => undefined,
      () => undefined,
    );
  }
  history.back();
  return Promise.resolve();
}

function closeModal() {
  const entrySlug = readUniverseSlug(history.state);
  // Clear on this instance immediately. The popstate path updates state too,
  // but that listener can belong to an island the router already swapped out.
  selectedPost.value = null;
  if (entrySlug) {
    const before = location.href;
    void historyBack().finally(() => {
      if (location.href !== before) return;
      const url = new URL(location.href);
      url.hash = "";
      const prev = (history.state ?? {}) as UniverseHistoryState;
      history.replaceState(
        {
          index: prev.index ?? 0,
          scrollX: prev.scrollX ?? 0,
          scrollY: prev.scrollY ?? 0,
        },
        "",
        url,
      );
    });
    return;
  }
  if (slugFromPostHash(location.hash)) {
    const url = new URL(location.href);
    url.hash = "";
    history.replaceState(history.state, "", url);
  }
}

function handleUniverseHistory(event: Event) {
  const slug = (event as CustomEvent<{ slug: string | null }>).detail?.slug;
  const post = slug ? allPosts.find((p) => p.slug === slug) : undefined;
  if (post) openPost(post, false);
  else selectedPost.value = null;
}

function adoptLandingDeepLink() {
  const slug =
    slugFromPostHash(location.hash) ?? readUniverseSlug(history.state);
  if (!slug) return;
  const post = allPosts.find((p) => p.slug === slug);
  if (!post) return;
  // Already our history entry (Back from the standalone article restores it).
  // Open the panel in place; pushing again would stack another copy.
  if (readUniverseSlug(history.state) === post.slug) {
    openPost(post, false);
    return;
  }
  // Cold load of `/#post/<slug>`: the landing entry IS the deep link, so split
  // it into [index, deep link]. Back then closes the panel instead of leaving.
  const bare = new URL(location.href);
  bare.hash = "";
  history.replaceState(history.state, "", bare);
  openPost(post, true);
}

function toggleCategory(category: PostCategory) {
  const next = new Set(activeCategories.value);
  if (next.has(category)) {
    next.delete(category);
  } else {
    next.add(category);
  }
  activeCategories.value = next;
  applyFilter(next);
}

onMounted(async () => {
  const el = container.value;
  if (!el) return;

  window.addEventListener("universe:history", handleUniverseHistory);
  let alive = true;
  onBeforeUnmount(() => {
    alive = false;
  });

  if (!webglAvailable()) {
    webglOk.value = false;
    usePostList();
    onBeforeUnmount(() => {
      window.removeEventListener("universe:history", handleUniverseHistory);
    });
    return;
  }

  // First-visit hint: fade in once, dismissed by time or first interaction.
  let hintTimer = 0;
  try {
    if (!localStorage.getItem(HINT_KEY)) {
      showHint.value = true;
      localStorage.setItem(HINT_KEY, "1");
      hintTimer = window.setTimeout(() => (showHint.value = false), 7000);
    }
  } catch {
    /* private mode: just skip the hint persistence */
  }

  // Low-power heuristic (small screens / touch): fewer particles and a lower
  // pixel-ratio cap keep phones cool; inertia off avoids fighting touch drags.
  const coarsePointer = window.matchMedia("(pointer: coarse)").matches;

  // Respect prefers-reduced-motion (live, in case the OS setting changes):
  // orbital/drift animation stops and bloom is dialed down, but the scene
  // still renders and stars stay hoverable/clickable.
  const reducedQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  let reducedMotion = reducedQuery.matches || graphics.reducedMotion === true;
  const handleReducedChange = (e: MediaQueryListEvent) => {
    osReduced.value = e.matches;
    reducedMotion = e.matches || graphics.reducedMotion === true;
  };
  reducedQuery.addEventListener("change", handleReducedChange);

  loadStage.value = t("gate.stage.boot");
  loadProgress.value = 8;
  await new Promise((resolve) => requestAnimationFrame(() => resolve()));
  if (!alive) return;
  const boot = QUALITY_PRESET[graphics.quality];

  const scene = new THREE.Scene();

  const camera = new THREE.PerspectiveCamera(
    55,
    el.clientWidth / el.clientHeight,
    0.1,
    500,
  );
  camera.position.set(0, 5.5, 16);

  const renderer = new THREE.WebGLRenderer({ antialias: boot.antialias });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, boot.dpr));
  renderer.setSize(el.clientWidth, el.clientHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  // Calm baseline: exposure pulled below 1 so the scene reads as a quiet,
  // deep-space backdrop that content can sit on top of, rather than a bright
  // showpiece competing with the article for attention.
  renderer.toneMappingExposure = 0.78;
  el.appendChild(renderer.domElement);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enablePan = false;
  controls.enableDamping = !coarsePointer;
  controls.dampingFactor = 0.08;
  controls.minDistance = 4.5;
  controls.maxDistance = 50;
  // Keep the camera above the gravity-well grid so users can freely orbit
  // 360° around the black hole without flipping underneath the "floor".
  controls.minPolarAngle = THREE.MathUtils.degToRad(15);
  controls.maxPolarAngle = THREE.MathUtils.degToRad(85);
  loadStage.value = t("gate.stage.stars");
  loadProgress.value = 28;
  await new Promise((resolve) => requestAnimationFrame(() => resolve()));
  if (!alive) {
    renderer.dispose();
    controls.dispose();
    return;
  }
  const starfield = createStarfield(boot.stars);
  const nebula = createNebula();
  const gravityGrid = createGravityGrid();
  loadStage.value = t("gate.stage.disk");
  loadProgress.value = 52;
  await new Promise((resolve) => requestAnimationFrame(() => resolve()));
  if (!alive) {
    renderer.dispose();
    controls.dispose();
    return;
  }
  const accretionDisk = createAccretionDisk({ count: boot.disk });
  const jets = createJets({ countPerJet: boot.jets });
  const dysonSphere = createDysonSphere();
  dysonSphere.setCoarsePointer(coarsePointer);
  const einsteinRing = createEinsteinRing();
  const tidalDebris = createTidalDebris();

  // Everything belonging to a single galaxy lives in this group so the view
  // transition can shrink/hide it as one unit; the starfield and nebula are
  // the shared backdrop across both views.
  const galaxyScene = new THREE.Group();
  galaxyScene.add(
    gravityGrid.lines,
    accretionDisk.points,
    jets.points,
    dysonSphere.group,
    einsteinRing,
    tidalDebris,
  );

  let contentStars = createContentStars(activeGalaxy.value.posts);
  galaxyScene.add(contentStars.group);

  const impostors = createGalaxyImpostors(galaxies, t);
  impostors.setActive(activeGalaxy.value.id);
  impostors.group.visible = false;

  scene.add(starfield, nebula, galaxyScene, impostors.group);

  applyFilter = (categories) =>
    contentStars.setFilter(categories.size > 0 ? categories : null);

  // Sidebar hover: mark the star so the frame loop swells its glow and slows
  // its orbit, exactly like a direct in-scene hover.
  highlightStar = (slug) => {
    contentStars.highlighted = slug ? contentStars.findBySlug(slug) : null;
  };

  // Swap the interactive stars over to another volume's posts. The rest of
  // the black-hole scene is galaxy-agnostic, so only the stars are rebuilt.
  function activateGalaxy(galaxy: Galaxy) {
    if (galaxy.id === activeGalaxy.value.id) return;
    flight = null;
    contentStars.focused = null;
    contentStars.hovered = null;
    contentStars.highlighted = null;
    galaxyScene.remove(contentStars.group);
    contentStars.dispose();
    contentStars = createContentStars(galaxy.posts);
    contentStars.setFilter(
      activeCategories.value.size > 0 ? activeCategories.value : null,
    );
    galaxyScene.add(contentStars.group);
    activeGalaxy.value = galaxy;
    impostors.setActive(galaxy.id);
  }

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));

  const lensingPass = new ShaderPass(LensingShader);
  lensingPass.uniforms.uAspect.value = el.clientWidth / el.clientHeight;
  composer.addPass(lensingPass);

  // Softer bloom with a higher threshold: only the brightest cores (photon
  // ring, star centers) glow, instead of the whole field smearing into haze.
  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(el.clientWidth, el.clientHeight),
    0.6,
    0.6,
    0.3,
  );
  composer.addPass(bloomPass);
  composer.addPass(new OutputPass());
  loadStage.value = t("gate.stage.camera");
  loadProgress.value = 84;

  function applyLive() {
    const cap = throttled.value ? 1 : QUALITY_PRESET[graphics.quality].dpr;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, cap));
    const width = el.clientWidth;
    const height = el.clientHeight;
    renderer.setSize(width, height);
    composer.setSize(width, height);
    bloomPass.setSize(width, height);
    lensingPass.uniforms.uAspect.value = width / height;
    const strength = throttled.value
      ? 0
      : bloomStrength(graphics.quality, graphics.bloom);
    bloomPass.enabled = strength > 0;
    bloomPass.strength = strength;
  }
  watch(
    () => [graphics.quality, graphics.bloom, throttled.value] as const,
    () => applyLive(),
  );

  // --- Reading mode -------------------------------------------------------
  // When an article opens, the scene eases into a dimmer, slower, more
  // transparent state so the backdrop stops competing with the content, then
  // eases back on close. Any content/modal code toggles it without coupling
  // to this component:
  //   window.dispatchEvent(new CustomEvent("blackhole:reading", { detail: true }))
  //   window.dispatchEvent(new CustomEvent("blackhole:reading", { detail: false }))
  const EXPLORE_STATE = { exposure: 0.78, bloom: 0.6, opacity: 1, speed: 1 };
  const READING_STATE = {
    exposure: 0.34,
    bloom: 0.3,
    opacity: 0.4,
    speed: 0.35,
  };

  // Every particle material that exposes uOpacity, gathered once so the frame
  // loop can fade the whole field together.
  const spriteMaterials: THREE.ShaderMaterial[] = [];
  scene.traverse((obj) => {
    const material = (obj as THREE.Points).material;
    if (
      material instanceof THREE.ShaderMaterial &&
      material.uniforms.uOpacity
    ) {
      spriteMaterials.push(material);
    }
  });

  let readingTarget = 0; // 0 = explore, 1 = reading
  let readingMix = 0; // eased value that actually drives the scene
  function handleReading(event: Event) {
    readingTarget = (event as CustomEvent<boolean>).detail ? 1 : 0;
  }
  window.addEventListener("blackhole:reading", handleReading as EventListener);

  // Opening a post drives reading mode (via the same decoupled event) and
  // freezes camera rotation so the backdrop holds still while reading.
  // OrbitControls keeps applying leftover drag inertia inside update() even
  // when `enabled` is false, which would walk the camera off the pose the
  // reader left. Drop that inertia and hold the pose until the panel closes.
  watch(selectedPost, (post) => {
    window.dispatchEvent(
      new CustomEvent("blackhole:reading", { detail: post !== null }),
    );
    controls.enabled = post === null && !transition;
    if (post) {
      const position = camera.position.clone();
      const quaternion = camera.quaternion.clone();
      const target = controls.target.clone();
      const damping = controls.enableDamping;
      // update() with damping off consumes leftover drag and also rewrites
      // the quaternion via lookAt. Put the pose back; only the inertia is dropped.
      controls.enableDamping = false;
      controls.update();
      controls.enableDamping = damping;
      camera.position.copy(position);
      camera.quaternion.copy(quaternion);
      controls.target.copy(target);
    }
  });

  // --- Semantic zoom: galaxy <-> galaxy group ------------------------------
  // Leaving a galaxy is a deliberate gesture: the camera first hard-stops at
  // its zoom wall (GALAXY_DIST.max), then wheeling further charges the exit
  // before the group view launches. Zooming in past TO_GALAXY_AT (or clicking
  // an impostor) dives back in. Each switch is a short "hyperspace dip":
  // exposure sinks to near-black at the midpoint, where the two worlds swap
  // visibility — no cross-view LOD needed. The camera always lands far from
  // the opposite trigger, which is the hysteresis that keeps the boundary
  // from flickering.
  const GALAXY_CAM = new THREE.Vector3(0, 5.5, 16);
  const GROUP_CAM = new THREE.Vector3(0, 20, 52);
  const GALAXY_DIST = { min: 4.5, max: 50 };
  const GROUP_DIST = { min: 16, max: 70 };
  const TO_GALAXY_AT = 20;
  const EXIT_WALL = GALAXY_DIST.max - 2; // "at the wall" once past this
  // Sustained zoom-out required at the wall before the pill starts charging.
  // Reaching the wall mid-scroll used to fill the bar instantly, which made it
  // easy to overshoot out of the galaxy; this short arm delay means only a
  // deliberate, held zoom-out leaves.
  const EXIT_ARM_DELAY = 0.35; // seconds
  const EXIT_GESTURE_GAP = 0.4; // idle beyond this ends the "still scrolling" run

  const easeIn = (x: number) => x * x * x;
  const easeOut = (x: number) => 1 - Math.pow(1 - x, 3);

  let transition: {
    from: "group" | "galaxy";
    to: "group" | "galaxy";
    t: number;
    camFrom: THREE.Vector3;
    camMid: THREE.Vector3;
    camReFrom: THREE.Vector3;
    camTo: THREE.Vector3;
    swapped: boolean;
    targetGalaxy: Galaxy | null;
  } | null = null;
  // Search hit living in another galaxy: focus it once the dive-in lands.
  let pendingFocusSlug: string | null = null;
  // Sidebar pick: open this post's reading panel when its flight arrives.
  // Grabbing the scene or leaving for the group view cancels it with the
  // flight, so an interrupted flight never pops a panel later.
  let openOnArrival: Post | null = null;
  // Overscroll accumulator behind the `exitProgress` ref (0 -> 1 launches).
  let exitCharge = 0;
  // Only the zoom-out that happens *while already pinned at the wall* charges
  // the exit: the scroll/pinch that carries the camera out to the wall leaves
  // `nearExitWall` false until it lands, so it can't overshoot into the group
  // view. Continuing to zoom out at the wall then fills the pill — but only once
  // it has been held for EXIT_ARM_DELAY (see wallDwell), so brushing past the
  // wall mid-scroll can't fill it. The charge drains once the gesture goes
  // quiet, so an abandoned attempt resets itself.
  let gestureIdle = Infinity; // seconds since the last zoom-out at the wall
  // Seconds of sustained zoom-out at the wall. Charging is armed only once this
  // passes EXIT_ARM_DELAY; it resets whenever the gesture stalls or we leave
  // the wall, so the delay must be earned by continuous scrolling each time.
  let wallDwell = 0;

  function startToGroup() {
    if (
      viewMode.value !== "galaxy" ||
      selectedPost.value ||
      observatoryOpen.value
    )
      return;
    viewMode.value = "toGroup";
    controls.enabled = false;
    exitCharge = 0;
    wallDwell = 0;
    exitProgress.value = 0;
    nearExitWall.value = false;
    // Hand the camera over from any in-progress search flight.
    flight = null;
    openOnArrival = null;
    contentStars.focused = null;
    impostors.setOpacity(0);
    transition = {
      from: "galaxy",
      to: "group",
      t: 0,
      camFrom: camera.position.clone(),
      // Keep pulling back along the current view ray...
      camMid: camera.position.clone().normalize().multiplyScalar(64),
      // ...then settle onto the group overview from slightly beyond it.
      camReFrom: GROUP_CAM.clone().multiplyScalar(1.2),
      camTo: GROUP_CAM.clone(),
      swapped: false,
      targetGalaxy: null,
    };
  }

  // Dive into a galaxy: from the group view (clicking an impostor, zooming
  // in) or straight from another galaxy (cross-galaxy search), which warps
  // directly through one dip instead of chaining two via the group view.
  function startToGalaxy(galaxy: Galaxy) {
    const from = viewMode.value;
    if (
      (from !== "group" && from !== "galaxy") ||
      selectedPost.value ||
      observatoryOpen.value
    )
      return;
    viewMode.value = "toGalaxy";
    controls.enabled = false;
    flight = null;
    contentStars.focused = null;
    hoveredGalaxy.value = null;
    impostors.hovered = null;
    const anchor =
      impostors.findById(galaxy.id)?.anchor.position ?? new THREE.Vector3();
    transition = {
      from,
      to: "galaxy",
      t: 0,
      camFrom: camera.position.clone(),
      // From the group: dive most of the way toward the chosen impostor.
      // From a galaxy: pull back along the view ray into the dip instead.
      camMid:
        from === "group"
          ? camera.position.clone().lerp(anchor, 0.75)
          : camera.position
              .clone()
              .normalize()
              .multiplyScalar(Math.max(camera.position.length() * 1.8, 34)),
      // Come out of the dip already inside the galaxy, easing to rest.
      camReFrom: GALAXY_CAM.clone().multiplyScalar(1.7),
      camTo: GALAXY_CAM.clone(),
      swapped: false,
      targetGalaxy: galaxy,
    };
  }
  requestGroupView = startToGroup;

  // Midpoint of the dip: the screen is near-black, swap worlds.
  function swapWorlds(to: "group" | "galaxy", targetGalaxy: Galaxy | null) {
    const inGalaxy = to === "galaxy";
    if (inGalaxy && targetGalaxy) activateGalaxy(targetGalaxy);
    galaxyScene.visible = inGalaxy;
    galaxyScene.scale.setScalar(1);
    impostors.group.visible = !inGalaxy;
    lensingPass.enabled = inGalaxy;
    controls.minDistance = inGalaxy ? GALAXY_DIST.min : GROUP_DIST.min;
    controls.maxDistance = inGalaxy ? GALAXY_DIST.max : GROUP_DIST.max;
  }

  // --- Search fly-to --------------------------------------------------------
  // Picking a search result pins the star (paused + highlighted) and eases the
  // camera along the origin->star ray to just beyond it, so the star ends up
  // centered with the black hole behind. Polar angle is clamped to the
  // controls' limits so OrbitControls never fights the flight.
  let flight: {
    from: THREE.Vector3;
    t: number;
    star: ReturnType<typeof contentStars.findBySlug>;
  } | null = null;
  const flightDest = new THREE.Vector3();
  const flightSpherical = new THREE.Spherical();
  flyToStar = (slug) => {
    // The star may live in another volume: switch galaxies first if needed.
    // From the group view, dive into the right galaxy and focus on arrival.
    if (viewMode.value === "group") {
      pendingFocusSlug = slug;
      startToGalaxy(findGalaxyOf(galaxies, slug) ?? activeGalaxy.value);
      return;
    }
    if (viewMode.value !== "galaxy") return; // mid-transition: ignore
    const home = findGalaxyOf(galaxies, slug);
    if (home && home.id !== activeGalaxy.value.id) {
      // Cross-galaxy hit: warp through the dip (never an unmasked swap) and
      // focus the star once the dive lands.
      pendingFocusSlug = slug;
      startToGalaxy(home);
      return;
    }
    const star = contentStars.findBySlug(slug);
    if (!star) return;
    contentStars.focused = star;
    flight = { from: camera.position.clone(), t: 0, star };
  };

  // Sidebar click: same flight as a search pick, plus the reading panel on
  // arrival. If flyToStar bailed (mid-transition, unknown slug) there is
  // nothing in progress, so drop the pending open instead of leaking it.
  flyToPostAndOpen = (post) => {
    openOnArrival = post;
    flyToStar(post.slug);
    if (!flight && !pendingFocusSlug) openOnArrival = null;
  };

  // --- Content-star picking ----------------------------------------------
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2(-2, -2); // offscreen until first move
  const downAt = { x: 0, y: 0 };
  const projected = new THREE.Vector3();

  function setPointer(event: PointerEvent) {
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  }
  function handlePointerMove(event: PointerEvent) {
    setPointer(event);
  }
  function handlePointerDown(event: PointerEvent) {
    downAt.x = event.clientX;
    downAt.y = event.clientY;
    // Grabbing the scene dismisses the hint and hands control back from any
    // in-progress search flight.
    showHint.value = false;
    flight = null;
    openOnArrival = null;
    contentStars.focused = null;
  }
  function handlePointerUp(event: PointerEvent) {
    // Distinguish a click from an orbit-drag: only treat near-stationary
    // releases as selections so dragging the camera never opens a post.
    const moved = Math.hypot(
      event.clientX - downAt.x,
      event.clientY - downAt.y,
    );
    if (moved > 6) return;
    setPointer(event);
    raycaster.setFromCamera(pointer, camera);
    if (viewMode.value === "galaxy") {
      contentStars.group.updateMatrixWorld(true);
      const hit = raycaster.intersectObjects(contentStars.pickables, false)[0];
      if (hit) {
        openPost(hit.object.userData.post as Post);
        return;
      }
      if (selectedPost.value || observatoryOpen.value) return;
      dysonSphere.group.updateMatrixWorld(true);
      const plateHit = raycaster.intersectObjects(
        dysonSphere.pickables,
        false,
      )[0];
      if (!plateHit) return;
      const index = dysonSphere.plateIndexFromObject(plateHit.object);
      if (index < 0) return;
      if (dysonSphere.isComplete()) {
        observatoryOpen.value = true;
        return;
      }
      const result = dysonSphere.chargePlate(index);
      if (!result.charged) return;
      flashDysonCharge(result.count);
      if (result.count >= DYSON_CHARGE_TARGET) {
        const reduced = osReduced.value || graphics.reducedMotion === true;
        if (reduced) {
          observatoryOpen.value = true;
        } else {
          dysonSphere.pulseCharged();
          window.clearTimeout(observatoryTimer);
          observatoryTimer = window.setTimeout(() => {
            if (!selectedPost.value) observatoryOpen.value = true;
          }, 500);
        }
      }
    } else if (viewMode.value === "group") {
      const hit = raycaster.intersectObjects(impostors.pickables, false)[0];
      if (hit) startToGalaxy(hit.object.userData.galaxy as Galaxy);
    }
  }
  // Shared gate + accumulator for both zoom-out gestures (wheel and pinch).
  // Charging is allowed only once the camera is pinned at the zoom wall
  // (`nearExitWall`), which the frame loop sets from the camera distance — so
  // the gesture that carries you out to the wall can't spill over into the
  // group view, but simply keeping going once you're there fills the pill.
  function chargeExit(amount: number) {
    if (
      viewMode.value !== "galaxy" ||
      transition ||
      selectedPost.value ||
      observatoryOpen.value ||
      galaxies.length < 2 ||
      !nearExitWall.value
    ) {
      return;
    }
    gestureIdle = 0;
    // Hold at the wall first: the arm timer (wallDwell) climbs in the frame loop
    // while the zoom-out keeps coming, and only past EXIT_ARM_DELAY does the bar
    // begin to fill — so a fleeting overscroll shows the pill but never charges.
    if (wallDwell < EXIT_ARM_DELAY) return;
    exitCharge = Math.min(1, exitCharge + amount);
    exitProgress.value = exitCharge;
    if (exitCharge >= 1) startToGroup();
  }

  // Wheel/trackpad zoom-out at the wall (~5 notches to launch). Line-mode
  // deltas (Firefox) are normalized and flick spikes capped so one aggressive
  // swipe can't fill the pill on its own.
  function handleExitWheel(event: WheelEvent) {
    if (event.deltaY <= 0) return;
    const delta = event.deltaMode === 1 ? event.deltaY * 33 : event.deltaY;
    chargeExit(Math.min(delta, 120) / 500);
  }

  // Touch zoom-out at the wall: OrbitControls clamps pinch-zoom at maxDistance,
  // so a continued pinch-together there charges the exit the same way wheel-out
  // does — giving phones a gesture to leave the galaxy, not just the breadcrumb.
  let lastPinchDist = 0;
  function pinchDistance(touches: TouchList) {
    return Math.hypot(
      touches[0].clientX - touches[1].clientX,
      touches[0].clientY - touches[1].clientY,
    );
  }
  function handleTouchStart(event: TouchEvent) {
    if (event.touches.length === 2)
      lastPinchDist = pinchDistance(event.touches);
  }
  function handleTouchMove(event: TouchEvent) {
    if (event.touches.length !== 2) return;
    const dist = pinchDistance(event.touches);
    // Fingers coming together (distance shrinking) is a zoom-out; spreading
    // apart zooms in and never charges.
    const closing = lastPinchDist - dist;
    lastPinchDist = dist;
    if (closing > 0) chargeExit(Math.min(closing, 40) / 220);
  }
  function handleTouchEnd(event: TouchEvent) {
    if (event.touches.length < 2) lastPinchDist = 0;
  }

  renderer.domElement.addEventListener("pointermove", handlePointerMove);
  renderer.domElement.addEventListener("pointerdown", handlePointerDown);
  renderer.domElement.addEventListener("pointerup", handlePointerUp);
  renderer.domElement.addEventListener("wheel", handleExitWheel, {
    passive: true,
  });
  renderer.domElement.addEventListener("touchstart", handleTouchStart, {
    passive: true,
  });
  renderer.domElement.addEventListener("touchmove", handleTouchMove, {
    passive: true,
  });
  renderer.domElement.addEventListener("touchend", handleTouchEnd, {
    passive: true,
  });
  renderer.domElement.addEventListener("touchcancel", handleTouchEnd, {
    passive: true,
  });

  function handleResize() {
    const width = el!.clientWidth;
    const height = el!.clientHeight;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height);
    composer.setSize(width, height);
    bloomPass.setSize(width, height);
    lensingPass.uniforms.uAspect.value = width / height;
  }
  window.addEventListener("resize", handleResize);

  const clock = new THREE.Clock();
  let frameId = 0;
  let running = false;
  let fpsFrames = 0;
  let fpsAccum = 0;
  let lowStreak = 0;
  let highStreak = 0;

  function animate() {
    if (!running || listFallback.value) {
      running = false;
      return;
    }
    frameId = requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.1);
    reducedMotion = osReduced.value || graphics.reducedMotion === true;

    // Frame-rate sample for the settings readout and the auto-saver.
    fpsFrames += 1;
    fpsAccum += dt;
    if (fpsAccum >= 0.5) {
      const sample = fpsFrames / fpsAccum;
      fps.value = Math.round(sample);
      fpsFrames = 0;
      fpsAccum = 0;
      if (graphics.autoLower) {
        if (sample < 30) {
          lowStreak += 1;
          highStreak = 0;
        } else if (sample > 48) {
          highStreak += 1;
          lowStreak = 0;
        } else {
          lowStreak = 0;
          highStreak = 0;
        }
        if (!throttled.value && lowStreak >= 3) throttled.value = true;
        else if (throttled.value && highStreak >= 4) throttled.value = false;
      } else if (throttled.value) {
        throttled.value = false;
      }
    }

    // Ease toward the current reading target (~0.3s response), then drive the
    // scene's brightness, bloom, particle opacity and animation speed from it.
    readingMix += (readingTarget - readingMix) * Math.min(1, dt * 3.5);
    const mix = readingMix;
    renderer.toneMappingExposure = THREE.MathUtils.lerp(
      EXPLORE_STATE.exposure,
      READING_STATE.exposure,
      mix,
    );
    const userBloom = throttled.value
      ? 0
      : bloomStrength(graphics.quality, graphics.bloom);
    // Reduced motion also means reduced glow: bloom is the single biggest
    // "shimmer" contributor, so it drops with the animation.
    const exploreBloom = reducedMotion ? Math.min(0.32, userBloom) : userBloom;
    bloomPass.enabled = userBloom > 0;
    bloomPass.strength = THREE.MathUtils.lerp(
      exploreBloom,
      userBloom > 0 ? READING_STATE.bloom : 0,
      mix,
    );
    const opacity = THREE.MathUtils.lerp(
      EXPLORE_STATE.opacity,
      READING_STATE.opacity,
      mix,
    );
    for (const material of spriteMaterials) {
      material.uniforms.uOpacity.value = opacity;
    }
    // Slow the motion in reading mode, stop it entirely under
    // prefers-reduced-motion; controls keep real time for input feel.
    const motion = reducedMotion
      ? 0
      : THREE.MathUtils.lerp(EXPLORE_STATE.speed, READING_STATE.speed, mix);
    const simDt = dt * motion;

    if (galaxyScene.visible) {
      accretionDisk.update(simDt, camera);
      gravityGrid.update(simDt);
      jets.update(simDt);
      dysonSphere.update(simDt, dt, reducedMotion);
      // Content stars get real dt for hover/filter easing, `motion` for orbits.
      contentStars.update(dt, motion, camera);
    }
    if (impostors.group.visible) {
      impostors.update(dt, motion);
    }

    // --- View transition: the hyperspace dip --------------------------------
    if (transition) {
      const duration = reducedMotion ? 0.35 : 1.5;
      transition.t = Math.min(1, transition.t + dt / duration);
      const t = transition.t;

      if (!transition.swapped && t >= 0.5) {
        transition.swapped = true;
        swapWorlds(transition.to, transition.targetGalaxy);
        camera.position.copy(transition.camReFrom);
      }

      if (t < 0.5) {
        const k = easeIn(t / 0.5);
        camera.position.lerpVectors(transition.camFrom, transition.camMid, k);
        if (transition.from === "galaxy") {
          // The galaxy recedes into a dot as the camera pulls away.
          galaxyScene.scale.setScalar(1 - k * 0.55);
        } else {
          impostors.setOpacity(1 - k);
        }
      } else {
        const k = easeOut((t - 0.5) / 0.5);
        camera.position.lerpVectors(transition.camReFrom, transition.camTo, k);
        if (transition.to === "group") {
          impostors.setOpacity(k);
        } else {
          galaxyScene.scale.setScalar(0.45 + k * 0.55);
        }
      }

      // Exposure sinks to near-black at the swap and recovers after.
      renderer.toneMappingExposure *= 1 - 0.9 * Math.sin(Math.PI * t);

      if (t >= 1) {
        const arrived = transition.to;
        transition = null;
        viewMode.value = arrived;
        controls.enabled = !selectedPost.value;
        if (arrived === "galaxy" && pendingFocusSlug) {
          const slug = pendingFocusSlug;
          pendingFocusSlug = null;
          flyToStar(slug);
        }
      }
    } else if (!selectedPost.value) {
      // The camera always orbits the origin, so its length is the distance.
      const dist = camera.position.length();
      // Exit pill: shown while parked at the galaxy's zoom wall. Continuing to
      // zoom out there charges it (see chargeExit); the charge drains away as
      // soon as the gesture goes quiet or the camera leaves the wall.
      const atWall =
        viewMode.value === "galaxy" && galaxies.length > 1 && dist >= EXIT_WALL;
      if (nearExitWall.value !== atWall) nearExitWall.value = atWall;
      gestureIdle += dt;
      if (!atWall) {
        exitCharge = 0;
        wallDwell = 0;
      } else if (gestureIdle <= EXIT_GESTURE_GAP) {
        // Still scrolling out at the wall: build the arm timer toward the
        // EXIT_ARM_DELAY that chargeExit waits on before it fills the bar.
        wallDwell += dt;
      } else {
        // Gesture stalled: forget the held time and let any charge drain away.
        wallDwell = 0;
        if (exitCharge > 0) exitCharge = Math.max(0, exitCharge - dt * 0.6);
      }
      if (exitProgress.value !== exitCharge) exitProgress.value = exitCharge;

      if (viewMode.value === "group" && dist <= TO_GALAXY_AT) {
        startToGalaxy(activeGalaxy.value);
      }
    } else if (nearExitWall.value) {
      nearExitWall.value = false;
    }

    // Search flight: ease the camera toward the pinned star's viewpoint.
    if (flight?.star) {
      flight.t += reducedMotion ? 1 : dt / 1.3;
      const a = Math.min(1, flight.t);
      const k = a < 0.5 ? 4 * a * a * a : 1 - Math.pow(-2 * a + 2, 3) / 2;
      const starPos = flight.star.mesh.position;
      flightDest
        .copy(starPos)
        .normalize()
        .multiplyScalar(starPos.length() + 6.5);
      flightSpherical.setFromVector3(flightDest);
      flightSpherical.phi = THREE.MathUtils.clamp(
        flightSpherical.phi,
        controls.minPolarAngle,
        controls.maxPolarAngle,
      );
      flightDest.setFromSpherical(flightSpherical);
      camera.position.lerpVectors(flight.from, flightDest, k);
      if (a >= 1) {
        flight = null;
        if (openOnArrival) {
          const post = openOnArrival;
          openOnArrival = null;
          openPost(post);
        }
      }
    }

    // Hover picking: skip while a post is open (the panel covers the scene)
    // or while a view transition is flying the camera.
    if (selectedPost.value || observatoryOpen.value || transition) {
      contentStars.hovered = null;
      hoveredPost.value = null;
      impostors.hovered = null;
      hoveredGalaxy.value = null;
      dysonSphere.hoverPlate(null);
      renderer.domElement.style.cursor = "default";
    } else if (viewMode.value === "group") {
      dysonSphere.hoverPlate(null);
      contentStars.hovered = null;
      hoveredPost.value = null;
      raycaster.setFromCamera(pointer, camera);
      const hit = raycaster.intersectObjects(impostors.pickables, false)[0];
      const mesh = (hit?.object as THREE.Mesh) ?? null;
      impostors.hovered = mesh;
      renderer.domElement.style.cursor = mesh ? "pointer" : "default";
      if (mesh) {
        hoveredGalaxy.value = mesh.userData.galaxy as Galaxy;
        // Hitboxes sit inside positioned anchors: project the world position.
        projected.setFromMatrixPosition(mesh.matrixWorld).project(camera);
        const rect = renderer.domElement.getBoundingClientRect();
        hoverStyle.value = {
          left: `${rect.left + ((projected.x + 1) / 2) * rect.width}px`,
          top: `${rect.top + ((1 - projected.y) / 2) * rect.height}px`,
        };
      } else {
        hoveredGalaxy.value = null;
      }
    } else {
      impostors.hovered = null;
      hoveredGalaxy.value = null;
      raycaster.setFromCamera(pointer, camera);
      contentStars.group.updateMatrixWorld(true);
      const hit = raycaster.intersectObjects(contentStars.pickables, false)[0];
      const mesh = (hit?.object as THREE.Mesh) ?? null;
      contentStars.hovered = mesh;
      if (mesh) {
        dysonSphere.hoverPlate(null);
        renderer.domElement.style.cursor = "pointer";
        hoveredPost.value = mesh.userData.post as Post;
        // Float the tooltip just above the star's projected screen position.
        projected.copy(mesh.position).project(camera);
        const rect = renderer.domElement.getBoundingClientRect();
        hoverStyle.value = {
          left: `${rect.left + ((projected.x + 1) / 2) * rect.width}px`,
          top: `${rect.top + ((1 - projected.y) / 2) * rect.height}px`,
        };
      } else {
        hoveredPost.value = null;
        dysonSphere.group.updateMatrixWorld(true);
        const plateHit = raycaster.intersectObjects(
          dysonSphere.pickables,
          false,
        )[0];
        const plateIndex = plateHit
          ? dysonSphere.plateIndexFromObject(plateHit.object)
          : -1;
        dysonSphere.hoverPlate(plateIndex >= 0 ? plateIndex : null);
        renderer.domElement.style.cursor =
          plateIndex >= 0 ? "pointer" : "default";
      }
    }

    // OrbitControls' update() re-clamps the camera to its distance limits,
    // which would fight the transition's own camera flight — skip it there.
    // Also hold the pose while a post is open (see the selectedPost watch).
    if (!transition && !selectedPost.value && !observatoryOpen.value)
      controls.update();

    // Feed the lensing pass how edge-on the disk is: 0 looking straight down
    // at it, 1 with the camera in its plane. Drives the fold-over arcs
    // (top/bottom) and disk lobes (left/right) in and the isotropic photon
    // ring out as the camera descends toward the disk.
    const edgeOn = 1 - Math.abs(camera.position.y) / camera.position.length();
    lensingPass.uniforms.uEdgeOn.value = THREE.MathUtils.smoothstep(
      edgeOn,
      0.15,
      0.75,
    );

    composer.render();
  }

  // Pause the whole render loop while the tab is hidden: no rAF, no GPU work.
  function start() {
    if (running) return;
    running = true;
    clock.getDelta(); // swallow the time spent hidden
    frameId = requestAnimationFrame(animate);
  }
  function stop() {
    running = false;
    cancelAnimationFrame(frameId);
  }
  function handleVisibility() {
    if (document.hidden) {
      stop();
    } else {
      start();
    }
  }
  document.addEventListener("visibilitychange", handleVisibility);
  applyLive();
  start();
  loadStage.value = t("gate.stage.ready");
  loadProgress.value = 100;
  sceneReady.value = true;
  if (enterArmed) enterUniverse();

  // Fade the static loading splash once the scene has actually painted a
  // frame (two rAFs after start = first frame is on screen), then drop it.
  const splash = document.getElementById("universe-loading");
  if (splash) {
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        splash.classList.add("universe-loading--done");
        window.setTimeout(() => splash.remove(), 800);
      }),
    );
  }

  // After the reading-mode watch is registered, so a landed deep link dims
  // the scene and freezes orbit the same way a click does.
  adoptLandingDeepLink();

  resetDysonPlates = () => {
    dysonSphere.reset();
  };

  onBeforeUnmount(() => {
    stop();
    window.clearTimeout(hintTimer);
    window.clearTimeout(chargeToastTimer);
    window.clearTimeout(observatoryTimer);
    window.removeEventListener("universe:history", handleUniverseHistory);
    window.removeEventListener("resize", handleResize);
    window.removeEventListener(
      "blackhole:reading",
      handleReading as EventListener,
    );
    document.removeEventListener("visibilitychange", handleVisibility);
    reducedQuery.removeEventListener("change", handleReducedChange);
    renderer.domElement.removeEventListener("pointermove", handlePointerMove);
    renderer.domElement.removeEventListener("pointerdown", handlePointerDown);
    renderer.domElement.removeEventListener("pointerup", handlePointerUp);
    renderer.domElement.removeEventListener("wheel", handleExitWheel);
    renderer.domElement.removeEventListener("touchstart", handleTouchStart);
    renderer.domElement.removeEventListener("touchmove", handleTouchMove);
    renderer.domElement.removeEventListener("touchend", handleTouchEnd);
    renderer.domElement.removeEventListener("touchcancel", handleTouchEnd);
    controls.dispose();
    composer.dispose();
    renderer.dispose();
    el.removeChild(renderer.domElement);

    scene.traverse((object) => {
      if (
        object instanceof THREE.Mesh ||
        object instanceof THREE.Points ||
        object instanceof THREE.Line
      ) {
        object.geometry.dispose();
        const material = object.material;
        if (Array.isArray(material)) {
          material.forEach((m) => m.dispose());
        } else {
          material.dispose();
        }
      } else if (object instanceof THREE.Sprite) {
        object.material.dispose();
      }
    });
  });
});
</script>

<template>
  <div class="fixed inset-0 font-sans">
    <div
      ref="container"
      class="fixed inset-0 h-screen w-screen overflow-hidden bg-black [&_canvas]:block"
    ></div>

    <UniverseGate
      v-if="webglOk && !entered"
      :progress="loadProgress"
      :stage="loadStage"
      :quality="graphics.quality"
      :detected="detectedQuality"
      :ready="true"
      @enter="enterUniverse"
      @fallback="usePostList"
      @quality="chooseGateQuality"
    />

    <template v-if="entered && webglOk && !listFallback">
      <!-- Where am I: 星系群 › 星系 breadcrumb; the group crumb zooms out. -->
      <UniverseBreadcrumb
        :view-mode="viewMode"
        :active-galaxy="activeGalaxy"
        :hidden="!!selectedPost || observatoryOpen"
        @open-group="openGroupView"
      />

      <QuickSearch
        :posts="allPosts"
        :hidden="!!selectedPost || observatoryOpen"
        @fly="onSearchFly"
        @open="onSearchOpen"
      />

      <!-- Profile link. Narrow: own row under the language switch. Wide: inline
           to its left. Hidden with the other corner controls while reading. -->
      <GitHubLink :hidden="!!selectedPost || observatoryOpen" />

      <!-- Article list sidebar: a normal blog-style index for quick browsing.
         Hovering an entry highlights its star; clicking opens the post. -->
      <PostListSidebar
        :posts="allPosts"
        :active="!selectedPost && !observatoryOpen && viewMode === 'galaxy'"
        @hover="hoverListPost"
        @open="openFromList"
      />

      <!-- Category legend: click a category to spotlight only its stars. -->
      <CategoryLegend
        :active="activeCategories"
        :hidden="!!selectedPost || observatoryOpen || viewMode !== 'galaxy'"
        @toggle="toggleCategory"
      />

      <!-- First-visit hint: one quiet line, gone after a moment or a touch. -->
      <!-- The exit pill shares this lane, so the first-visit hint yields to it. -->
      <HintToast :show="showHint && !nearExitWall">{{
        t("hint.explore")
      }}</HintToast>

      <!-- Group view hint: how to get back into a galaxy. -->
      <HintToast :show="viewMode === 'group'">{{ t("hint.group") }}</HintToast>

      <!-- Exit pill: parked at the zoom wall — keep scrolling to leave. -->
      <ExitChargePill :visible="nearExitWall" :progress="exitProgress" />

      <!-- Corner "?" button + controls guide panel. Gear sits just to its left. -->
      <GraphicsSettings
        :hidden="!!selectedPost || observatoryOpen"
        :settings="graphics"
        :fps="fps"
        :throttled="throttled"
        :os-reduced="osReduced"
        @quality="chooseQuality"
        @bloom="
          (on) => {
            graphics.bloom = on;
            persistGraphics();
          }
        "
        @auto-lower="
          (on) => {
            graphics.autoLower = on;
            if (!on) throttled = false;
            persistGraphics();
          }
        "
        @reduced="
          (on) => {
            graphics.reducedMotion = on;
            persistGraphics();
          }
        "
      />
      <InfoGuide
        :hidden="!!selectedPost || observatoryOpen"
        :multi-galaxy="galaxies.length > 1"
      />

      <DysonChargeToast
        :show="showDysonCharge && !observatoryOpen && !selectedPost"
        :count="dysonChargeCount"
        :target="DYSON_CHARGE_TARGET"
      />

      <!-- Hover tooltip: minimal card floated above the focused star. -->
      <StarTooltip
        v-if="hoveredPost && !selectedPost && hoverStyle"
        :position="hoverStyle"
        :title="hoveredPost.title"
        :meta="postMeta(hoveredPost, t)"
        :tags="hoveredPost.tags"
      />

      <!-- Hover tooltip for a galaxy impostor in the group view. -->
      <StarTooltip
        v-if="hoveredGalaxy && hoverStyle && viewMode === 'group'"
        :position="hoverStyle"
        :title="t('galaxy.name', { n: hoveredGalaxy.index })"
        :meta="`${hoveredGalaxy.era} · ${t('galaxy.postCount', { count: hoveredGalaxy.posts.length })}`"
      />

      <!-- Reading panel: glassmorphism card shown when a post is open. -->
      <ReadingPanel
        :post="selectedPost"
        :html="selectedHtml"
        @close="closeModal"
      />

      <ObservatoryPanel
        :open="observatoryOpen && !selectedPost"
        :posts="allPosts"
        :galaxy-count="galaxies.length"
        @close="closeObservatory"
        @reset="resetObservatory"
      />
    </template>
  </div>
</template>
