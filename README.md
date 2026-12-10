# Lost & Found AI

A minimal, hackathon-ready AI-powered Lost & Found platform built with **Next.js (App Router)**, **TypeScript**, and **Tailwind CSS**, ready to push to **GitHub** and deploy on **Vercel** with zero external database setup.

## Features
- **Intake Agent (`/api/items`)**: Logs lost and found reports with optional photo upload, location, timestamp, and private verification details. Extracts descriptive tags using Gemini multimodal AI (or built-in heuristic fallback).
- **Autonomous Matching Agent (`/api/match`)**: Compares lost and found reports across category, description/image tags, location, and timestamp to surface ranked matches with confidence scores and reasoning.
- **Ownership Verification Agent (`/api/verify`)**: Generates targeted verification questions and evaluates claimant answers without exposing private finder details. Issues a recovery handoff code upon verification.
- **Notifications**: Logs automated status updates for intake, potential matches, and recovery handoff.

## Running Locally
```bash
npm install
npm run dev
```
Open `http://localhost:3000`.

### Optional: Enable Gemini AI
Create `.env.local` (see `.env.example`) and add:
```
GEMINI_API_KEY=your_gemini_api_key
```
Without `GEMINI_API_KEY`, the app automatically runs in **Heuristic AI Mode** so all matching and verification flows still work out of the box.

## Deploying to Vercel
1. Push this repository to GitHub.
2. Import the repository in [Vercel](https://vercel.com).
3. (Optional) Add `GEMINI_API_KEY` in Vercel Project Settings → Environment Variables.
4. Click **Deploy**.
