'use strict';
/* Default catalogue / settings used on a brand-new database that has no legacy JSON to import. */

const SEED_CATEGORIES = [
  { id: 1, name: "Power Tools", slug: "power", icon: "⚡", description: "Brushless hammer drills, impact wrenches, and cordless grinders.", count: "8,420 SKUs", thumbnail: null, order: 1, featured: true },
  { id: 2, name: "Hand Tools", slug: "hand", icon: "🔧", description: "72-tooth ratchet sets, forged wrenches, and bar clamps.", count: "11,150 SKUs", thumbnail: null, order: 2, featured: true },
  { id: 3, name: "Fasteners & Anchors", slug: "fasteners", icon: "🔩", description: "Grade 10.9 structural bolts and 316 stainless wedge anchors.", count: "19,800 SKUs", thumbnail: null, order: 3, featured: true },
  { id: 4, name: "Safety & PPE", slug: "safety", icon: "🦺", description: "ANSI A5 cut-resistant gloves and panoramic anti-fog goggles.", count: "5,300 SKUs", thumbnail: null, order: 4, featured: true },
  { id: 5, name: "Hydraulics & Lifting", slug: "hydraulics", icon: "🏋️", description: "2-ton dual-pump floor jacks and load-rated shop cranes.", count: "2,140 SKUs", thumbnail: null, order: 5, featured: true },
  { id: 6, name: "Measuring & Precision", slug: "measuring", icon: "📐", description: "360° green cross-line lasers and 0.0005\" digital calipers.", count: "3,190 SKUs", thumbnail: null, order: 6, featured: true },
  { id: 7, name: "Pneumatics & Fittings", slug: "pneumatics", icon: "🔗", description: "Push-to-connect PC fittings, PU air hose, and quick couplers.", count: "4,200 SKUs", thumbnail: null, order: 7, featured: true }
];

const SEED_SETTINGS = {
  siteName: "TOOLTREK HARDWARE",
  tagline: "Industrial Power Tools, Fasteners & Safety Gear",
  metaTitle: "TOOLTREK HARDWARE — Industrial Power Tools, Fasteners & Safety Gear",
  metaDescription: "ToolTrek Hardware engineers battle-tested power tools, structural fasteners, and jobsite safety gear for crews who measure uptime in decades.",
  metaKeywords: "industrial hardware, power tools, brushless drill, structural fasteners, anchor bolts, safety PPE, hydraulic jack, laser level, contractor tools",
  ogImage: "/assets/logo-badge.svg",
  canonicalBase: "https://tooltrekhardware.com",
  phone: "1-800-TOOLTREK",
  email: "dispatch@tooltrekhardware.com",
  address: "4800 Industrial Parkway, Suite 120, Detroit",
  announcement: "⚡ Free Express Freight over $250 • ISO 9001:2025 Certified • Same-Day Dispatch before 4PM EST",
  freeShipThreshold: 250,
  heroEyebrow: "INDUSTRIAL HARDWARE • BUILT FOR THE LONG TREK",
  heroSubtitle: "ToolTrek Hardware engineers battle-tested power tools, structural fasteners, and jobsite safety gear for crews who measure uptime in decades—not days.",
  heroWords: ["Power Tools", "Structural Fasteners", "Hydraulic Jacks", "Safety Gear", "Precision Lasers"],
  heroCtaPrimaryLabel: "Explore Full Catalog",
  heroCtaPrimaryHref: "products.html",
  heroCtaSecondaryLabel: "Build Custom Tool",
  heroCtaSecondaryHref: "#configurator",
  social: { facebook: "#", instagram: "#", linkedin: "#", twitter: "#", youtube: "#" },
  currency: "USD",
  shippingFlat: 25
};

const SEED_PRODUCTS = [
  { id: 1, sku: "TT-20VHD", name: "TrekDrive 20V Brushless Hammer Drill", slug: "trekdrive-20v-brushless-hammer-drill", cat: "power", catLabel: "Power Tools", price: 189.99, rating: 4.9, reviews: 312, stock: 84, badge: "HOT", badgeClass: "hot", icon: "drill", spec: "1,200 in-lbs • 20V Max", description: "Flagship brushless hammer drill built for heavy-duty framing and masonry.", featured: true, thumbnail: null, image: null, gallery: [], variants: [], specs: [{ label: "Voltage", value: "20V Max" }, { label: "Torque", value: "1,200 in-lbs" }, { label: "Chuck", value: "1/2\" Keyless" }, { label: "Warranty", value: "48 Months" }] },
  { id: 2, sku: "TT-RAT12", name: "TitanGrip 12-Pc Metric/SAE Ratchet Set", slug: "titangrip-12-pc-ratchet-set", cat: "hand", catLabel: "Hand Tools", price: 79.5, rating: 4.8, reviews: 198, stock: 120, badge: "TOP RATED", badgeClass: "", icon: "wrench", spec: "Chrome Vanadium • 72T", description: "Precision-forged ratchet set with 72-tooth low-profile head.", featured: true, thumbnail: null, image: null, gallery: [], variants: [], specs: [{ label: "Material", value: "Chrome Vanadium" }, { label: "Teeth", value: "72T" }, { label: "Pieces", value: "12" }, { label: "Drive", value: "1/4 & 3/8" }] },
  { id: 3, sku: "TT-AFM12", name: "AnchorForce M12 Structural Bolt Kit (50pk)", slug: "anchorforce-m12-bolt-kit", cat: "fasteners", catLabel: "Fasteners & Anchors", price: 42.0, rating: 4.9, reviews: 420, stock: 310, badge: "BULK", badgeClass: "new", icon: "bolt", spec: "Grade 10.9 • HDG Coated", description: "Hot-dip galvanized Grade 10.9 structural bolts for steel framing.", featured: true, thumbnail: null, image: null, gallery: [], variants: [], specs: [{ label: "Size", value: "M12" }, { label: "Grade", value: "10.9" }, { label: "Coating", value: "Hot-Dip Galvanized" }, { label: "Pack", value: "50 pcs" }] },
  { id: 4, sku: "TT-GLV5", name: "ArmorShield Pro Cut-Resistant Gloves", slug: "armorshield-pro-cut-resistant-gloves", cat: "safety", catLabel: "Safety & PPE", price: 24.99, rating: 4.7, reviews: 145, stock: 190, badge: "ANSI A5", badgeClass: "", icon: "glove", spec: "Level 5 Cut • Touchscreen", description: "ANSI A5 rated gloves with nitrile-foam palm and touchscreen fingertips.", featured: false, thumbnail: null, image: null, gallery: [], variants: [], specs: [{ label: "Cut Level", value: "ANSI A5" }, { label: "Coating", value: "Nitrile Foam" }, { label: "Touch", value: "Touchscreen" }, { label: "Pack", value: "1 Pair" }] },
  { id: 5, sku: "TT-JCK2T", name: "VortexLift 2-Ton Hydraulic Jack", slug: "vortexlift-2-ton-hydraulic-jack", cat: "hydraulics", catLabel: "Hydraulics & Lifting", price: 245.0, rating: 4.9, reviews: 88, stock: 26, badge: "HEAVY DUTY", badgeClass: "hot", icon: "jack", spec: "4,000 lbs • Dual Pump", description: "Dual-piston low-profile floor jack rated for 2 tons.", featured: true, thumbnail: null, image: null, gallery: [], variants: [], specs: [{ label: "Capacity", value: "4,000 lbs" }, { label: "Lift", value: "18.5\"" }, { label: "Pump", value: "Dual Pistons" }, { label: "Weight", value: "38 kg" }] },
  { id: 6, sku: "TT-LSR360", name: "LaserTrek 360° Green Cross-Line Level", slug: "lasertrek-360-green-cross-line-level", cat: "measuring", catLabel: "Measuring & Precision", price: 129.0, rating: 4.8, reviews: 230, stock: 64, badge: "PRECISION", badgeClass: "new", icon: "laser", spec: "±1/16\" • Self-Leveling", description: "Green 360° self-leveling laser with ±1/16-inch accuracy.", featured: false, thumbnail: null, image: null, gallery: [], variants: [], specs: [{ label: "Beam", value: "Green 360°" }, { label: "Accuracy", value: "±1/16\"" }, { label: "Range", value: "30m" }, { label: "Battery", value: "Li-ion" }] },
  { id: 7, sku: "TT-PC8", name: "Pneumatic PC Connector 8mm Series", slug: "pneumatic-pc-connector-8mm-series", cat: "pneumatics", catLabel: "Pneumatics & Fittings", price: 42.5, rating: 4.9, reviews: 264, stock: 310, badge: "SIZE SERIES", badgeClass: "new", icon: "bolt", spec: "Tube 8mm • 5 Thread Sizes • Push-to-Connect", description: "Nickel-plated brass push-to-connect PC series straight connector for 8mm polyurethane air tubing.", featured: true, thumbnail: null, image: null, gallery: [], specs: [{ label: "Tube OD", value: "8 mm" }, { label: "Body Material", value: "Nickel-Plated Brass" }, { label: "Working Pressure", value: "0–1.0 MPa (145 psi)" }, { label: "Temperature", value: "-20°C to +60°C" }, { label: "Seal", value: "NBR O-Ring" }], variants: [{ id: "PC8-5M", label: "PC 8-5M — 5mm Thread", price: 42.5, stock: 120, sku: "TT-PC8-5M" }, { id: "PC8-6M", label: "PC 8-6M — 6mm Thread", price: 44.0, stock: 95, sku: "TT-PC8-6M" }, { id: "PC8-01", label: "PC 8-01 — 1/8\" BSPT", price: 45.5, stock: 84, sku: "TT-PC8-01" }, { id: "PC8-02", label: "PC 8-02 — 1/4\" BSPT", price: 47.0, stock: 76, sku: "TT-PC8-02" }, { id: "PC8-03", label: "PC 8-03 — 3/8\" BSPT", price: 49.5, stock: 52, sku: "TT-PC8-03" }, { id: "PC8-04", label: "PC 8-04 — 1/2\" BSPT", price: 52.0, stock: 40, sku: "TT-PC8-04" }] },
  { id: 8, sku: "TT-PU8", name: "Polyurethane Air Hose 8mm Series", slug: "polyurethane-air-hose-8mm-series", cat: "pneumatics", catLabel: "Pneumatics & Fittings", price: 18.5, rating: 4.8, reviews: 142, stock: 275, badge: "LENGTH SERIES", badgeClass: "hot", icon: "jack", spec: "8mm ID • 10m / 50m / 100m Rolls", description: "Flexible high-visibility polyurethane air hose compatible with PC push-to-connect fittings.", featured: false, thumbnail: null, image: null, gallery: [], specs: [{ label: "Inner Diameter", value: "8 mm" }, { label: "Working Pressure", value: "1.0 MPa" }, { label: "Material", value: "Polyurethane (PU)" }], variants: [{ id: "PU8-10", label: "10m Roll", price: 18.5, stock: 150, sku: "TT-PU8-10" }, { id: "PU8-50", label: "50m Roll", price: 52.0, stock: 80, sku: "TT-PU8-50" }, { id: "PU8-100", label: "100m Roll", price: 89.0, stock: 45, sku: "TT-PU8-100" }] },
  { id: 9, sku: "TT-QC4", name: "Pneumatic Quick Coupler Set (4pc)", slug: "pneumatic-quick-coupler-set-4pc", cat: "pneumatics", catLabel: "Pneumatics & Fittings", price: 34.5, rating: 4.8, reviews: 96, stock: 140, badge: "TOP RATED", badgeClass: "", icon: "wrench", spec: "1/4\" BSP • Steel Body", description: "Hardened steel quick-release air coupler set for workshop compressors and pneumatic tools.", featured: false, thumbnail: null, image: null, gallery: [], variants: [], specs: [{ label: "Thread", value: "1/4\" BSP" }, { label: "Material", value: "Hardened Steel" }, { label: "Pieces", value: "4" }] }
];

module.exports = { SEED_CATEGORIES, SEED_SETTINGS, SEED_PRODUCTS };
