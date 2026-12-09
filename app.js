const $ = (selector) => document.querySelector(selector);
const esc = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (char) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        char
      ],
  );
const validConfig = (config) =>
  /^https:\/\/[^\s]+$/i.test(config.SUPABASE_URL || "") &&
  !!config.SUPABASE_ANON_KEY &&
  config.SUPABASE_ANON_KEY.length > 20;
const config = {
  ...(typeof CONFIG === "undefined" ? {} : CONFIG),
};
try {
  const saved = JSON.parse(
    localStorage.getItem("reserveSupabaseConfig") || "{}",
  );
  if (!validConfig(config) && saved.url && saved.key) {
    config.SUPABASE_URL = saved.url;
    config.SUPABASE_ANON_KEY = saved.key;
  }
} catch (_) {}
const supabaseClient =
  validConfig(config) && window.supabase?.createClient
    ? window.supabase.createClient(
        config.SUPABASE_URL,
        config.SUPABASE_ANON_KEY,
      )
    : null;

let user = null;
let products = [];
let activeCategory = "Tout";
let toastTimer;
const toast = (message) => {
  const element = $("#toast");
  element.textContent = message;
  element.classList.add("on");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => element.classList.remove("on"), 3200);
};
const euro = (value) =>
  new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(
    Number(value) || 0,
  );
const imageFallback = (category = "") => {
  const normalized = category.toLowerCase();
  if (normalized.includes("boisson")) return "🥤";
  if (normalized.includes("fruit")) return "🍎";
  if (normalized.includes("snack") || normalized.includes("gâteau"))
    return "🍪";
  if (normalized.includes("sandwich") || normalized.includes("repas"))
    return "🥪";
  return "🛍️";
};

// --- Administration & réglages de la boutique -----------------------------
const SHOP_STORAGE_KEY = "reserveShopSettings";
const DEFAULT_SHOP = {
  name: "la réserve",
  subtitle: "LA BOUTIQUE DU LYCÉE",
  heroText:
    "Un creux entre deux cours ? Retrouve ici ce qui est dispo dans la réserve, son prix et le stock du moment.",
  lowStock: 5,
  categories: ["Boissons", "Snacks", "Sandwichs", "Fruits", "Gâteaux", "Autres"],
  showStockBadges: true,
  showDescriptions: true,
};
const normalizeSettings = (value) => {
  const source = value && typeof value === "object" ? value : {};
  const merged = { ...DEFAULT_SHOP, ...source };
  return {
    name: String(merged.name || DEFAULT_SHOP.name).trim().slice(0, 60) ||
      DEFAULT_SHOP.name,
    subtitle: String(merged.subtitle ?? "").trim().slice(0, 60),
    heroText: String(merged.heroText ?? "").trim().slice(0, 300),
    lowStock: Math.max(0, Math.round(Number(merged.lowStock) || 0)),
    categories: Array.isArray(merged.categories)
      ? [
          ...new Set(
            merged.categories
              .map((category) => String(category).trim().slice(0, 40))
              .filter(Boolean),
          ),
        ].slice(0, 40)
      : [...DEFAULT_SHOP.categories],
    showStockBadges: merged.showStockBadges !== false,
    showDescriptions: merged.showDescriptions !== false,
  };
};
// null = clé ADMIN_EMAILS absente de config.js → ancien comportement (tout
// compte connecté est administrateur). Sinon : liste blanche.
const configAdmins =
  typeof CONFIG !== "undefined" && Array.isArray(CONFIG.ADMIN_EMAILS)
    ? new Set(
        CONFIG.ADMIN_EMAILS.map((email) =>
          String(email).trim().toLowerCase(),
        ).filter(Boolean),
      )
    : null;
let settings = normalizeSettings({
  ...DEFAULT_SHOP,
  ...(typeof CONFIG !== "undefined" ? CONFIG.SHOP : null),
});
let isAdmin = false;
let teamEmails = [];
let manageTab = "products";
let manageQuery = "";

const catalogueProducts = () => products.filter((product) => product.visible !== false);
const computeAdmin = () => {
  const email = String(user?.email || "").trim().toLowerCase();
  isAdmin = !!user && (configAdmins === null || configAdmins.has(email) ||
    teamEmails.includes(email));
};
async function refreshAdminAccess() {
  teamEmails = [];
  if (supabaseClient && user) {
    const { data, error } = await supabaseClient
      .from("admins")
      .select("email");
    if (!error && Array.isArray(data))
      teamEmails = data
        .map((row) => String(row.email || "").trim().toLowerCase())
        .filter(Boolean);
  }
  computeAdmin();
}
function applyLocalSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(SHOP_STORAGE_KEY) || "null");
    if (saved && typeof saved === "object")
      settings = normalizeSettings({ ...settings, ...saved });
  } catch (_) {}
}
async function loadShopSettings() {
  if (!supabaseClient) return;
  const { data, error } = await supabaseClient
    .from("shop_settings")
    .select("value")
    .eq("key", "shop")
    .maybeSingle();
  if (!error && data?.value)
    settings = normalizeSettings({ ...settings, ...data.value });
  applySettings();
}
async function persistShopSettings() {
  localStorage.setItem(SHOP_STORAGE_KEY, JSON.stringify(settings));
  if (!supabaseClient || !user) return true;
  const { error } = await supabaseClient.from("shop_settings").upsert(
    {
      key: "shop",
      value: settings,
      updated_at: new Date().toISOString(),
      updated_by: user.id,
    },
    { onConflict: "key" },
  );
  if (error) {
    toast("Réglages gardés en local seulement : " + error.message);
    return false;
  }
  return true;
}
function renderCategoryOptions() {
  const list = $("#categoryOptions");
  if (list)
    list.innerHTML = settings.categories
      .map((category) => `<option value="${esc(category)}"></option>`)
      .join("");
}
function applySettings() {
  const name = settings.name || DEFAULT_SHOP.name;
  const subtitle = settings.subtitle || "";
  $(".brand strong").textContent = name;
  $(".brand small").textContent = subtitle;
  const heroText = $(".hero-text");
  if (heroText) heroText.textContent = settings.heroText;
  const footerBrand = $(".footer-brand");
  if (footerBrand) footerBrand.innerHTML = `${esc(name)}<span>.</span>`;
  const titled = name.charAt(0).toUpperCase() + name.slice(1);
  document.title = subtitle
    ? `${titled} — ${subtitle.charAt(0) +
        subtitle.slice(1).toLowerCase()}`
    : `${titled} — Boutique du lycée`;
  document.body.classList.toggle("hide-stock-badges", !settings.showStockBadges);
  document.body.classList.toggle(
    "hide-descriptions",
    !settings.showDescriptions,
  );
  renderCategoryOptions();
}

function openOverlay(id) {
  $(`#${id}`).hidden = false;
  document.body.style.overflow = "hidden";
}
function closeOverlay(id) {
  $(`#${id}`).hidden = true;
  if (!$(".overlay:not([hidden])")) document.body.style.overflow = "";
}
document
  .querySelectorAll("[data-close]")
  .forEach((button) =>
    button.addEventListener("click", () => closeOverlay(button.dataset.close)),
  );
document.querySelectorAll(".overlay").forEach((overlay) =>
  overlay.addEventListener("click", (event) => {
    if (event.target === overlay) closeOverlay(overlay.id);
  }),
);
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape")
    document
      .querySelectorAll(".overlay:not([hidden])")
      .forEach((overlay) => closeOverlay(overlay.id));
});

function showLogin() {
  if (!supabaseClient) {
    $("#loginMessage").textContent =
      "Ajoute la configuration Supabase du shop pour activer la connexion Google.";
    $("#googleLogin").hidden = true;
    $("#setup").hidden = false;
    try {
      const saved = JSON.parse(
        localStorage.getItem("reserveSupabaseConfig") || "{}",
      );
      $("#setupUrl").value = saved.url || "";
      $("#setupKey").value = saved.key || "";
    } catch (_) {}
  } else {
    $("#googleLogin").hidden = false;
    $("#setup").hidden = true;
  }
  openOverlay("loginOverlay");
}
$("#accountButton").addEventListener("click", async () => {
  if (!user) return showLogin();
  if (window.confirm("Se déconnecter de la boutique ?")) {
    const { error } = await supabaseClient.auth.signOut();
    if (error) toast("Déconnexion impossible : " + error.message);
  }
});
$("#hintLogin").addEventListener("click", showLogin);
$("#googleLogin").addEventListener("click", async () => {
  if (!supabaseClient) return showLogin();
  const redirectTo =
    config.AUTH_REDIRECT ||
    `${location.origin}${location.pathname.replace(/index\.html?$/i, "")}`;
  const { error } = await supabaseClient.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo },
  });
  if (error) toast("Connexion impossible : " + error.message);
});
$("#setupSave").addEventListener("click", () => {
  const url = $("#setupUrl").value.trim().replace(/\/+$/, "");
  const key = $("#setupKey").value.trim();
  if (!/^https:\/\/[^\s/]+$/i.test(url))
    return toast("Adresse Supabase invalide.");
  if (key.length < 20) return toast("Clé publique invalide.");
  localStorage.setItem("reserveSupabaseConfig", JSON.stringify({ url, key }));
  location.reload();
});

function renderCategories() {
  const names = [
    "Tout",
    ...new Set(
      catalogueProducts()
        .map((product) => product.category?.trim())
        .filter(Boolean)
        .sort((a, b) => a.localeCompare(b, "fr")),
    ),
  ];
  $("#categories").innerHTML = names
    .map(
      (name) =>
        `<button class="category-chip ${activeCategory === name ? "active" : ""}" type="button" data-category="${esc(name)}">${esc(name)}</button>`,
    )
    .join("");
  $("#categories")
    .querySelectorAll("button")
    .forEach((button) =>
      button.addEventListener("click", () => {
        activeCategory = button.dataset.category;
        renderCategories();
        renderProducts();
      }),
    );
}
function renderProducts() {
  const query = $("#search").value.trim().toLocaleLowerCase("fr");
  const items = catalogueProducts();
  const visible = items.filter((product) => {
    const matchesQuery =
      `${product.name} ${product.description || ""} ${product.category || ""}`
        .toLocaleLowerCase("fr")
        .includes(query);
    return (
      matchesQuery &&
      (activeCategory === "Tout" || product.category === activeCategory)
    );
  });
  const totalStock = items.reduce(
    (total, product) => total + (Number(product.stock) || 0),
    0,
  );
  $("#productCount").textContent =
    `${items.length} produit${items.length === 1 ? "" : "s"} · ${totalStock} article${totalStock === 1 ? "" : "s"} en stock`;
  const productsContainer = $("#products");
  if (!user) {
    productsContainer.innerHTML =
      '<div class="empty-state"><span>🔒</span><b>La boutique est réservée aux élèves connectés</b><p>Connecte-toi avec Google pour voir les produits disponibles.</p></div>';
    return;
  }
  if (!visible.length) {
    const message = items.length
      ? "Aucun produit ne correspond à ta recherche."
      : "La réserve est encore vide.";
    const hint = items.length
      ? "Essaie un autre mot ou une autre catégorie."
      : isAdmin
        ? "Ouvre le menu Gestion pour ajouter les premiers produits."
        : "Reviens plus tard, la réserve se remplit au fil de la journée.";
    productsContainer.innerHTML = `<div class="empty-state"><span>${items.length ? "🔎" : "🛍️"}</span><b>${message}</b><p>${hint}</p></div>`;
    return;
  }
  productsContainer.innerHTML = visible
    .map((product) => {
      const stock = Number(product.stock) || 0;
      const badgeClass =
        stock === 0 ? "out" : stock < settings.lowStock ? "low" : "";
      const stockText = stock === 0 ? "Épuisé" : `${stock} en stock`;
      const fallback = esc(product.emoji || "") || imageFallback(product.category);
      const img = product.image_url
        ? `<img src="${esc(product.image_url)}" alt="${esc(product.name)}" loading="lazy">`
        : `<span class="fallback" aria-hidden="true">${fallback}</span>`;
      return `<article class="product-card">
      <div class="product-image">${img}<span class="stock-badge ${badgeClass}">${stockText}</span></div>
      <div class="product-info">
        <p class="product-category">${esc(product.category || "À découvrir")}</p>
        <h3 class="product-title">${esc(product.name)}</h3>
        <p class="product-description">${esc(product.description || "Un petit plaisir à retrouver dans la réserve.")}</p>
        <div class="product-bottom"><span class="product-price">${euro(product.price)}</span>${isAdmin ? `<button class="edit-product" type="button" data-edit="${esc(product.id)}">Gérer le produit</button>` : ""}</div>
      </div>
    </article>`;
    })
    .join("");
  productsContainer.querySelectorAll("img").forEach((image) =>
    image.addEventListener(
      "error",
      () => {
        const category =
          image.closest(".product-card")?.querySelector(".product-category")
            ?.textContent || "";
        image.replaceWith(
          Object.assign(document.createElement("span"), {
            className: "fallback",
            textContent: imageFallback(category),
            ariaHidden: "true",
          }),
        );
      },
      { once: true },
    ),
  );
  productsContainer
    .querySelectorAll("[data-edit]")
    .forEach((button) =>
      button.addEventListener("click", () =>
        openProductForm(
          products.find(
            (product) => String(product.id) === button.dataset.edit,
          ),
        ),
      ),
    );
}
$("#search").addEventListener("input", renderProducts);

async function loadProducts() {
  if (!supabaseClient || !user) {
    products = [];
    renderCategories();
    renderProducts();
    return;
  }
  $("#productCount").textContent = "Chargement des produits…";
  const { data, error } = await supabaseClient
    .from("products")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) {
    products = [];
    renderCategories();
    renderProducts();
    if (error.code === "42P01" || error.code === "PGRST205")
      toast(
        "La table produits manque dans Supabase. Applique le script SQL de la boutique.",
      );
    else toast("Chargement impossible : " + error.message);
    return;
  }
  products = data || [];
  if (
    activeCategory !== "Tout" &&
    !products.some((product) => product.category === activeCategory)
  )
    activeCategory = "Tout";
  renderCategories();
  renderProducts();
}

function openProductForm(product = null) {
  if (!isAdmin)
    return toast("Seuls les administrateurs peuvent modifier la boutique.");
  $("#productForm").reset();
  $("#productId").value = product?.id || "";
  $("#productName").value = product?.name || "";
  $("#productPrice").value = product?.price ?? "";
  $("#productStock").value = product?.stock ?? "";
  $("#productCategory").value = product?.category || "";
  $("#productImage").value = product?.image_url || "";
  $("#productEmoji").value = product?.emoji || "";
  $("#productVisible").checked = product ? product.visible !== false : true;
  $("#productDescription").value = product?.description || "";
  renderCategoryOptions();
  $("#formTitle").textContent = product
    ? "Modifier le produit"
    : "Ajouter un produit";
  $("#saveProduct").innerHTML = product
    ? "Enregistrer les modifications <span>↗</span>"
    : "Ajouter à la boutique <span>↗</span>";
  $("#deleteProduct").hidden = !product;
  openOverlay("productOverlay");
}
$("#addProduct").addEventListener("click", () => openProductForm());
$("#productForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!supabaseClient || !user)
    return toast("Connecte-toi avant de modifier la boutique.");
  const id = $("#productId").value;
  const product = {
    name: $("#productName").value.trim(),
    price: Number($("#productPrice").value),
    stock: Number($("#productStock").value),
    category: $("#productCategory").value.trim() || "Autres",
    image_url: $("#productImage").value.trim() || null,
    emoji: $("#productEmoji").value.trim() || null,
    visible: $("#productVisible").checked,
    description: $("#productDescription").value.trim() || null,
    updated_at: new Date().toISOString(),
  };
  if (
    product.price < 0 ||
    product.stock < 0 ||
    !Number.isInteger(product.stock)
  )
    return toast("Vérifie le prix et le stock indiqués.");
  const button = $("#saveProduct");
  button.disabled = true;
  try {
    const query = id
      ? supabaseClient.from("products").update(product).eq("id", id)
      : supabaseClient
          .from("products")
          .insert({ ...product, created_by: user.id });
    const { error } = await query;
    if (error) throw error;
    closeOverlay("productOverlay");
    await refreshCatalogue();
    toast(id ? "Produit mis à jour." : "Produit ajouté à la boutique.");
  } catch (error) {
    if (error.code === "42501" || /row-level security/i.test(error.message || ""))
      toast("Accès refusé : seuls les administrateurs peuvent modifier la boutique.");
    else toast("Enregistrement impossible : " + error.message);
  } finally {
    button.disabled = false;
  }
});
$("#deleteProduct").addEventListener("click", async () => {
  const id = $("#productId").value;
  if (!id) return;
  if (!(await removeProduct(id))) return;
  closeOverlay("productOverlay");
  await refreshCatalogue();
  toast("Produit supprimé.");
});

// --- Menu « Gestion » (réservé aux administrateurs) -----------------------
async function refreshCatalogue() {
  await loadProducts();
  if (!$("#manageOverlay").hidden) renderManage();
}
async function removeProduct(id) {
  const product = products.find((item) => String(item.id) === String(id));
  if (!product) return false;
  if (!window.confirm(`Supprimer « ${product.name} » de la boutique ?`))
    return false;
  const { error } = await supabaseClient.from("products").delete().eq("id", id);
  if (error) {
    toast("Suppression impossible : " + error.message);
    return false;
  }
  return true;
}
async function adjustStock(id, delta) {
  const product = products.find((item) => String(item.id) === String(id));
  if (!product) return;
  const current = Number(product.stock) || 0;
  const next = Math.max(0, current + delta);
  if (next === current) return;
  const { error } = await supabaseClient
    .from("products")
    .update({ stock: next, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) return toast("Stock impossible à mettre à jour : " + error.message);
  await refreshCatalogue();
}
async function toggleVisible(id) {
  const product = products.find((item) => String(item.id) === String(id));
  if (!product) return;
  const wasHidden = product.visible === false;
  const { error } = await supabaseClient
    .from("products")
    .update({
      visible: wasHidden,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id);
  if (error) return toast("Modification impossible : " + error.message);
  await refreshCatalogue();
  toast(wasHidden ? "Produit visible dans le catalogue." : "Produit masqué du catalogue.");
}
function openManage() {
  if (!isAdmin)
    return toast("Seuls les administrateurs peuvent gérer la boutique.");
  manageQuery = "";
  $("#manageSearch").value = "";
  switchManageTab("products");
  openOverlay("manageOverlay");
}
function switchManageTab(tab) {
  manageTab = tab;
  document
    .querySelectorAll("[data-manage-tab]")
    .forEach((button) => {
      const active = button.dataset.manageTab === tab;
      button.classList.toggle("active", active);
      button.setAttribute("aria-selected", String(active));
    });
  const panels = {
    products: "manageProducts",
    categories: "manageCategories",
    settings: "manageSettings",
    team: "manageTeam",
  };
  Object.entries(panels).forEach(([name, id]) => {
    $(`#${id}`).hidden = name !== tab;
  });
  renderManage();
}
function renderManage() {
  if (!isAdmin) return;
  if (manageTab === "products") renderManageProducts();
  else if (manageTab === "categories") renderManageCategories();
  else if (manageTab === "settings") renderManageSettings();
  else renderManageTeam();
}
function renderManageProducts() {
  const query = manageQuery.trim().toLocaleLowerCase("fr");
  const list = products.filter((product) =>
    `${product.name} ${product.description || ""} ${product.category || ""}`
      .toLocaleLowerCase("fr")
      .includes(query),
  );
  const hiddenCount = products.filter((product) => product.visible === false)
    .length;
  const totalStock = products.reduce(
    (total, product) => total + (Number(product.stock) || 0),
    0,
  );
  $("#manageStats").textContent =
    `${products.length} produit${products.length === 1 ? "" : "s"} · ${totalStock} article${totalStock === 1 ? "" : "s"} en stock` +
    (hiddenCount ? ` · ${hiddenCount} masqué${hiddenCount > 1 ? "s" : ""}` : "");
  const container = $("#manageList");
  if (!products.length) {
    container.innerHTML =
      '<div class="empty-state"><span>🛍️</span><b>La réserve est vide</b><p>Ajoute ton premier produit avec le bouton « Ajouter ».</p></div>';
    return;
  }
  if (!list.length) {
    container.innerHTML =
      '<div class="empty-state"><span>🔎</span><b>Aucun produit trouvé</b><p>Essaie un autre mot-clé.</p></div>';
    return;
  }
  container.innerHTML = list
    .map((product) => {
      const stock = Number(product.stock) || 0;
      const thumb = product.image_url
        ? `<img src="${esc(product.image_url)}" alt="">`
        : esc(product.emoji || "") || imageFallback(product.category);
      return `<div class="manage-row ${product.visible === false ? "is-hidden" : ""}">
      <div class="manage-thumb">${thumb}</div>
      <div class="manage-main">
        <b>${esc(product.name)}</b>
        <span>${esc(product.category || "Autres")} · ${euro(product.price)}${product.visible === false ? " · masqué" : ""}</span>
      </div>
      <div class="manage-stock">
        <button type="button" data-manage="stock" data-delta="-1" data-id="${esc(product.id)}" aria-label="Retirer un article du stock">−</button>
        <b>${stock}</b>
        <button type="button" data-manage="stock" data-delta="1" data-id="${esc(product.id)}" aria-label="Ajouter un article au stock">＋</button>
      </div>
      <div class="manage-actions">
        <button type="button" data-manage="vis" data-id="${esc(product.id)}" title="Masquer ou afficher">${product.visible === false ? "🚫" : "👁"}</button>
        <button type="button" data-manage="edit" data-id="${esc(product.id)}">Modifier</button>
        <button type="button" class="danger" data-manage="del" data-id="${esc(product.id)}">Supprimer</button>
      </div>
    </div>`;
    })
    .join("");
  container.querySelectorAll("img").forEach((image) =>
    image.addEventListener(
      "error",
      () =>
        image.replaceWith(
          Object.assign(document.createElement("span"), {
            textContent: "🛍️",
          }),
        ),
      { once: true },
    ),
  );
}
const categoryCounts = () => {
  const counts = {};
  products.forEach((product) => {
    const name = (product.category || "Autres").trim() || "Autres";
    counts[name] = (counts[name] || 0) + 1;
  });
  return counts;
};
function renderManageCategories() {
  const counts = categoryCounts();
  const names = [
    ...new Set([...settings.categories, ...Object.keys(counts)]),
  ].sort((a, b) => a.localeCompare(b, "fr"));
  const container = $("#manageCategoryList");
  if (!names.length) {
    container.innerHTML =
      '<div class="empty-state"><span>🗂️</span><b>Aucune catégorie</b><p>Ajoute une catégorie avec le champ ci-dessus.</p></div>';
    return;
  }
  container.innerHTML = names
    .map((name) => {
      const count = counts[name] || 0;
      return `<div class="category-row">
        <span class="category-row-name">${esc(name)}</span>
        <span class="category-row-count">${count} produit${count > 1 ? "s" : ""}</span>
        <button type="button" data-cat="rename" data-name="${esc(name)}">Renommer</button>
        <button type="button" class="danger" data-cat="remove" data-name="${esc(name)}">Retirer</button>
      </div>`;
    })
    .join("");
}
function renderManageSettings() {
  $("#settingName").value = settings.name;
  $("#settingSubtitle").value = settings.subtitle;
  $("#settingHeroText").value = settings.heroText;
  $("#settingLowStock").value = settings.lowStock;
  $("#settingBadges").checked = settings.showStockBadges;
  $("#settingDescriptions").checked = settings.showDescriptions;
}
function renderManageTeam() {
  const own = String(user?.email || "").trim().toLowerCase();
  const rows = [
    ...teamEmails.map((email) => ({
      email,
      inTeam: true,
      inConfig: !!configAdmins?.has(email),
    })),
    ...(configAdmins
      ? [...configAdmins]
          .filter((email) => !teamEmails.includes(email))
          .map((email) => ({ email, inTeam: false, inConfig: true }))
      : []),
  ];
  const container = $("#teamList");
  const note = configAdmins
    ? ""
    : '<p class="panel-copy">Aucune liste ADMIN_EMAILS dans config.js : tous les comptes connectés sont administrateurs.</p>';
  if (!rows.length) {
    container.innerHTML =
      note +
      '<div class="empty-state"><span>👥</span><b>Aucun administrateur</b><p>Ajoute une adresse e-mail pour donner accès au menu Gestion.</p></div>';
    return;
  }
  container.innerHTML =
    note +
    rows
      .map(({ email, inTeam, inConfig }) => {
        const isSelf = email === own;
        const badge = inTeam && inConfig ? "config.js + Supabase" : inConfig ? "config.js" : "Supabase";
        return `<div class="team-row">
        <b>${esc(email)}</b>
        <span class="team-badge">${badge}</span>
        ${isSelf ? '<span class="team-badge you">Toi</span>' : ""}
        <button type="button" class="danger" data-team="${esc(email)}" ${inTeam && !isSelf ? "" : "disabled"}>Retirer</button>
      </div>`;
      })
      .join("");
}

$("#manageButton").addEventListener("click", openManage);
document
  .querySelectorAll("[data-manage-tab]")
  .forEach((button) =>
    button.addEventListener("click", () =>
      switchManageTab(button.dataset.manageTab),
    ),
  );
$("#manageSearch").addEventListener("input", (event) => {
  manageQuery = event.target.value;
  renderManageProducts();
});
$("#manageAdd").addEventListener("click", () => openProductForm());
$("#manageList").addEventListener("click", async (event) => {
  const button = event.target.closest("button[data-manage]");
  if (!button) return;
  const id = button.dataset.id;
  if (button.dataset.manage === "edit") {
    const product = products.find((item) => String(item.id) === String(id));
    if (product) openProductForm(product);
  } else if (button.dataset.manage === "del") {
    if (await removeProduct(id)) {
      await refreshCatalogue();
      toast("Produit supprimé.");
    }
  } else if (button.dataset.manage === "stock") {
    await adjustStock(id, Number(button.dataset.delta) || 0);
  } else if (button.dataset.manage === "vis") {
    await toggleVisible(id);
  }
});
$("#manageCategoryAdd").addEventListener("click", async () => {
  const input = $("#manageCategoryInput");
  const name = input.value.trim().slice(0, 40);
  if (!name) return toast("Donne un nom à la catégorie.");
  if (
    settings.categories.some(
      (category) =>
        category.toLocaleLowerCase("fr") === name.toLocaleLowerCase("fr"),
    )
  )
    return toast("Cette catégorie existe déjà.");
  settings.categories = [...settings.categories, name];
  input.value = "";
  await persistShopSettings();
  renderCategoryOptions();
  renderManageCategories();
  toast("Catégorie ajoutée.");
});
$("#manageCategoryList").addEventListener("click", async (event) => {
  const button = event.target.closest("button[data-cat]");
  if (!button) return;
  const action = button.dataset.cat;
  const name = button.dataset.name;
  const counts = categoryCounts();
  if (action === "rename") {
    const answer = window.prompt("Nouveau nom de la catégorie", name);
    if (answer === null) return;
    const renamed = answer.trim().slice(0, 40);
    if (!renamed || renamed === name) return;
    const { error } = await supabaseClient
      .from("products")
      .update({ category: renamed, updated_at: new Date().toISOString() })
      .eq("category", name);
    if (error) return toast("Renommage impossible : " + error.message);
    settings.categories = settings.categories.map((category) =>
      category === name ? renamed : category,
    );
    await persistShopSettings();
    await refreshCatalogue();
    renderManageCategories();
    renderCategoryOptions();
    toast("Catégorie renommée partout.");
  } else if (action === "remove") {
    if (counts[name]) {
      if (
        !window.confirm(
          `« ${name} » est utilisée par ${counts[name]} produit${counts[name] > 1 ? "s" : ""}. Tout réaffecter à « Autres » ?`,
        )
      )
        return;
      const { error } = await supabaseClient
        .from("products")
        .update({ category: "Autres", updated_at: new Date().toISOString() })
        .eq("category", name);
      if (error) return toast("Retrait impossible : " + error.message);
    }
    settings.categories = settings.categories.filter(
      (category) => category !== name,
    );
    await persistShopSettings();
    await refreshCatalogue();
    renderManageCategories();
    renderCategoryOptions();
    toast("Catégorie retirée.");
  }
});
$("#settingsForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  settings = normalizeSettings({
    ...settings,
    name: $("#settingName").value,
    subtitle: $("#settingSubtitle").value,
    heroText: $("#settingHeroText").value,
    lowStock: $("#settingLowStock").value,
    showStockBadges: $("#settingBadges").checked,
    showDescriptions: $("#settingDescriptions").checked,
  });
  const saved = await persistShopSettings();
  applySettings();
  renderCategories();
  renderProducts();
  renderManageSettings();
  toast(saved ? "Réglages enregistrés." : "Réglages appliqués sur cet appareil.");
});
$("#teamForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const email = $("#teamEmail").value.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    return toast("Adresse e-mail invalide.");
  if (teamEmails.includes(email)) return toast("Cet administrateur est déjà ajouté.");
  const { error } = await supabaseClient.from("admins").insert({ email });
  if (error)
    return toast(
      error.code === "23505"
        ? "Cet administrateur est déjà ajouté."
        : "Ajout impossible : " + error.message,
    );
  $("#teamEmail").value = "";
  await refreshAdminAccess();
  updateAccount();
  renderManageTeam();
  toast("Administrateur ajouté.");
});
$("#teamList").addEventListener("click", async (event) => {
  const button = event.target.closest("button[data-team]");
  if (!button || button.disabled) return;
  const email = button.dataset.team;
  if (email === String(user?.email || "").trim().toLowerCase()) return;
  if (!window.confirm(`Retirer ${email} des administrateurs ?`)) return;
  const { error } = await supabaseClient
    .from("admins")
    .delete()
    .eq("email", email);
  if (error) return toast("Suppression impossible : " + error.message);
  await refreshAdminAccess();
  updateAccount();
  renderManageTeam();
  toast(
    configAdmins?.has(email)
      ? "Retiré de Supabase (toujours actif via config.js)."
      : "Administrateur retiré.",
  );
});

function updateAccount() {
  const label = $("#accountLabel");
  const avatar = $("#accountAvatar");
  const add = $("#addProduct");
  const hint = $("#loginHint");
  const manage = $("#manageButton");
  if (user) {
    label.textContent =
      user.user_metadata?.name?.split(" ")[0] ||
      user.email?.split("@")[0] ||
      "Mon compte";
    if (user.user_metadata?.avatar_url)
      avatar.innerHTML = `<img src="${esc(user.user_metadata.avatar_url)}" alt="">`;
    else avatar.textContent = (label.textContent[0] || "↗").toUpperCase();
    $("#accountButton").setAttribute(
      "aria-label",
      `Compte ${label.textContent} — cliquer pour se déconnecter`,
    );
    add.hidden = !isAdmin;
    manage.hidden = !isAdmin;
    hint.hidden = true;
    if (!isAdmin && !$("#manageOverlay").hidden) closeOverlay("manageOverlay");
  } else {
    label.textContent = "Connexion";
    avatar.textContent = "↗";
    $("#accountButton").setAttribute("aria-label", "Connexion avec Google");
    add.hidden = true;
    manage.hidden = true;
    hint.hidden = false;
    if (!$("#manageOverlay").hidden) closeOverlay("manageOverlay");
  }
}
async function handleSession(session) {
  const nextUser = session?.user || null;
  const changed = user?.id !== nextUser?.id;
  user = nextUser;
  if (changed) {
    await refreshAdminAccess();
    updateAccount();
    await loadShopSettings();
    await loadProducts();
  } else {
    updateAccount();
  }
  if (user) closeOverlay("loginOverlay");
  else if (supabaseClient) showLogin();
}

applyLocalSettings();
applySettings();

if (supabaseClient) {
  supabaseClient.auth.onAuthStateChange((_event, session) => {
    void handleSession(session);
  });
  supabaseClient.auth.getSession().then(({ data, error }) => {
    if (error)
      toast("Vérification de la session impossible : " + error.message);
    void handleSession(data?.session || null);
  });
} else {
  updateAccount();
  renderCategories();
  renderProducts();
  showLogin();
}

// Après le retour de Google, afficher une erreur OAuth lisible si besoin.
const authParams = new URLSearchParams(
  `${location.search.replace(/^\?/, "")}&${location.hash.replace(/^#/, "")}`,
);
const authError =
  authParams.get("error_description") || authParams.get("error");
if (authError) {
  showLogin();
  setTimeout(
    () => toast(decodeURIComponent(authError.replace(/\+/g, " "))),
    250,
  );
}
