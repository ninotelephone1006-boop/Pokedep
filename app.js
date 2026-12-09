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
      products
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
  const visible = products.filter((product) => {
    const matchesQuery =
      `${product.name} ${product.description || ""} ${product.category || ""}`
        .toLocaleLowerCase("fr")
        .includes(query);
    return (
      matchesQuery &&
      (activeCategory === "Tout" || product.category === activeCategory)
    );
  });
  const totalStock = products.reduce(
    (total, product) => total + (Number(product.stock) || 0),
    0,
  );
  $("#productCount").textContent =
    `${products.length} produit${products.length === 1 ? "" : "s"} · ${totalStock} article${totalStock === 1 ? "" : "s"} en stock`;
  const productsContainer = $("#products");
  if (!user) {
    productsContainer.innerHTML =
      '<div class="empty-state"><span>🔒</span><b>La boutique est réservée aux élèves connectés</b><p>Connecte-toi avec Google pour voir les produits disponibles.</p></div>';
    return;
  }
  if (!visible.length) {
    const message = products.length
      ? "Aucun produit ne correspond à ta recherche."
      : "La réserve est encore vide.";
    productsContainer.innerHTML = `<div class="empty-state"><span>${products.length ? "🔎" : "🛍️"}</span><b>${message}</b><p>${products.length ? "Essaie un autre mot ou une autre catégorie." : "Ajoute les produits disponibles pour les afficher ici."}</p></div>`;
    return;
  }
  productsContainer.innerHTML = visible
    .map((product) => {
      const stock = Number(product.stock) || 0;
      const badgeClass = stock === 0 ? "out" : stock < 5 ? "low" : "";
      const stockText = stock === 0 ? "Épuisé" : `${stock} en stock`;
      const img = product.image_url
        ? `<img src="${esc(product.image_url)}" alt="${esc(product.name)}" loading="lazy">`
        : `<span class="fallback" aria-hidden="true">${imageFallback(product.category)}</span>`;
      return `<article class="product-card">
      <div class="product-image">${img}<span class="stock-badge ${badgeClass}">${stockText}</span></div>
      <div class="product-info">
        <p class="product-category">${esc(product.category || "À découvrir")}</p>
        <h3 class="product-title">${esc(product.name)}</h3>
        <p class="product-description">${esc(product.description || "Un petit plaisir à retrouver dans la réserve.")}</p>
        <div class="product-bottom"><span class="product-price">${euro(product.price)}</span>${user ? `<button class="edit-product" type="button" data-edit="${esc(product.id)}">Gérer le produit</button>` : ""}</div>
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
  $("#productForm").reset();
  $("#productId").value = product?.id || "";
  $("#productName").value = product?.name || "";
  $("#productPrice").value = product?.price ?? "";
  $("#productStock").value = product?.stock ?? "";
  $("#productCategory").value = product?.category || "";
  $("#productImage").value = product?.image_url || "";
  $("#productDescription").value = product?.description || "";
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
    await loadProducts();
    toast(id ? "Produit mis à jour." : "Produit ajouté à la boutique.");
  } catch (error) {
    toast("Enregistrement impossible : " + error.message);
  } finally {
    button.disabled = false;
  }
});
$("#deleteProduct").addEventListener("click", async () => {
  const id = $("#productId").value;
  if (!id || !window.confirm("Supprimer ce produit de la boutique ?")) return;
  const { error } = await supabaseClient.from("products").delete().eq("id", id);
  if (error) return toast("Suppression impossible : " + error.message);
  closeOverlay("productOverlay");
  await loadProducts();
  toast("Produit supprimé.");
});

function updateAccount() {
  const label = $("#accountLabel");
  const avatar = $("#accountAvatar");
  const add = $("#addProduct");
  const hint = $("#loginHint");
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
    add.hidden = false;
    hint.hidden = true;
  } else {
    label.textContent = "Connexion";
    avatar.textContent = "↗";
    $("#accountButton").setAttribute("aria-label", "Connexion avec Google");
    add.hidden = true;
    hint.hidden = false;
  }
}
async function handleSession(session) {
  const nextUser = session?.user || null;
  const changed = user?.id !== nextUser?.id;
  user = nextUser;
  updateAccount();
  if (changed) await loadProducts();
  if (user) closeOverlay("loginOverlay");
  else if (supabaseClient) showLogin();
}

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
