// Fita · configuració de la venda. És l'únic fitxer que cal tocar per activar les llicències.
// Mentre "llicencies" sigui false, l'app és completa i gratuïta per a tothom (com ara).
// Passos: crea el producte a Lemon Squeezy amb «License keys» activat i omple aquests valors (vegeu VENDA.md).
"use strict";
const FITA_CONFIG = {
  llicencies: false,   // true = cal llicència Pro per passar de les rutes gratuïtes
  compra: "",          // enllaç de compra de Lemon Squeezy (Share → Checkout link), p. ex. "https://fita.lemonsqueezy.com/buy/…"
  botiga: 0,           // Store ID de Lemon Squeezy (Settings → Stores): evita que s'acceptin claus d'altres botigues
  producte: 0,         // Product ID (opcional): només s'accepten claus d'aquest producte
  rutesGratis: 2,      // rutes que es poden tenir sense llicència
  diesSenseConnexio: 30 // dies que la llicència funciona sense poder-la comprovar
};
