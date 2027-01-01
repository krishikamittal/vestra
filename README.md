# AI Personal Stylist and Smart Wardrobe

A mobile app (React Native, Expo, TypeScript) that catalogues your wardrobe, suggests outfits from clothes you own, previews them on your photo and tracks fashion spending. Built and tried on iPhone through Expo Go.

## Features
- Accounts and style profile
- Wardrobe with AI tagging and multi-item detection from an outfit photo
- Stylist chat with voice input, spoken replies, weather and budget awareness
- Virtual try-on, outfit calendar, budgets, receipt scanning, wishlist
- Find My Look: describe or upload an item and open retailer searches

## Architecture
App -> Supabase (Auth, Postgres with Row Level Security, private Storage) -> Edge Functions (`detect`, `stylist`, `tryon`, `assist`) -> Gemini and the FASHN VTON 1.5 Hugging Face demo. Weather comes from Open-Meteo.

## Setup
1. `npm install`
2. Copy `.env.example` to `.env`; add your Supabase URL and publishable key.
3. In the Supabase SQL Editor run, in order: schema, wardrobe, categories, stylist, more, body, extras (all in `supabase/`).
4. Deploy the four functions in `supabase/functions/` with legacy JWT verification off (each checks the user itself).
5. Add the secrets `GEMINI_API_KEY` and `HF_TOKEN` in Supabase.
6. `npx expo start -c`, then scan the QR code.

## Limitations
- Try-on is an illustration: colour and fit can differ, and it depends on a shared free service.
- Shopping opens retailer searches; there are no in-app listings or prices.
- Free tiers have rate limits. Gemini's free tier may use submitted content to improve Google's products.
- Not yet built: password reset, account deletion, background removal, custom categories.
