import { lazy } from 'react';
import { createBrowserRouter, Navigate } from 'react-router-dom';
import { AppLayout } from '@/app/layouts/AppLayout';
import NotFoundPage from '@/app/router/NotFoundPage';

// Route-level code splitting: each feature is its own chunk.
const DashboardPage = lazy(() => import('@/features/dashboard/DashboardPage'));
const StudioPage = lazy(() => import('@/features/instruments/StudioPage'));
const PianoPage = lazy(() => import('@/features/instruments/piano/PianoPage'));
const GuitarPage = lazy(() => import('@/features/instruments/guitar/GuitarPage'));
const BassPage = lazy(() => import('@/features/instruments/bass/BassPage'));
const DrumsPage = lazy(() => import('@/features/instruments/drums/DrumsPage'));
const UkulelePage = lazy(() => import('@/features/instruments/ukulele/UkulelePage'));
const LyrePage = lazy(() => import('@/features/instruments/lyre/LyrePage'));
const ViolinPage = lazy(() => import('@/features/instruments/violin/ViolinPage'));
const SynthPage = lazy(() => import('@/features/instruments/synth/SynthPage'));
const AcademyPage = lazy(() => import('@/features/academy/AcademyPage'));
const CoursePage = lazy(() => import('@/features/academy/CoursePage'));
const LessonPage = lazy(() => import('@/features/academy/LessonPage'));
const TunerPage = lazy(() => import('@/features/tuner/TunerPage'));
const SheetPlayerPage = lazy(() => import('@/features/sheet-player/SheetPlayerPage'));
const TheoryLayout = lazy(() => import('@/features/music-theory/TheoryLayout'));
const TheoryHome = lazy(() => import('@/features/music-theory/TheoryHome'));
const ChordLibraryPage = lazy(() => import('@/features/music-theory/chords/ChordLibraryPage'));
const ScaleLibraryPage = lazy(() => import('@/features/music-theory/scales/ScaleLibraryPage'));
const CircleOfFifthsPage = lazy(() => import('@/features/music-theory/circle-of-fifths/CircleOfFifthsPage'));
const ProgressionsPage = lazy(() => import('@/features/music-theory/progressions/ProgressionsPage'));
const EarTrainingPage = lazy(() => import('@/features/music-theory/ear-training/EarTrainingPage'));
const PracticeLabPage = lazy(() => import('@/features/practice/PracticeLabPage'));
const BackingTracksPage = lazy(() => import('@/features/backing-tracks/BackingTracksPage'));
const TrackDetailPage = lazy(() => import('@/features/backing-tracks/TrackDetailPage'));
const JamStudioPage = lazy(() => import('@/features/backing-tracks/JamStudioPage'));
const ProfilePage = lazy(() => import('@/features/profile/ProfilePage'));
const SettingsPage = lazy(() => import('@/features/settings/SettingsPage'));

export const router = createBrowserRouter([
  {
    path: '/',
    element: <AppLayout />,
    children: [
      { index: true, element: <DashboardPage /> },
      { path: 'studio', element: <StudioPage /> },
      { path: 'studio/piano', element: <PianoPage /> },
      { path: 'studio/guitar', element: <GuitarPage /> },
      { path: 'studio/bass', element: <BassPage /> },
      { path: 'studio/drums', element: <DrumsPage /> },
      { path: 'studio/ukulele', element: <UkulelePage /> },
      { path: 'studio/lyre', element: <LyrePage /> },
      { path: 'studio/violin', element: <ViolinPage /> },
      { path: 'studio/synth', element: <SynthPage /> },
      { path: 'learn', element: <AcademyPage /> },
      { path: 'learn/:courseId', element: <CoursePage /> },
      { path: 'learn/:courseId/:lessonId', element: <LessonPage /> },
      { path: 'tuner', element: <TunerPage /> },
      { path: 'sheet', element: <SheetPlayerPage /> },
      {
        path: 'theory',
        element: <TheoryLayout />,
        children: [
          { index: true, element: <TheoryHome /> },
          { path: 'chords', element: <ChordLibraryPage /> },
          { path: 'scales', element: <ScaleLibraryPage /> },
          { path: 'circle-of-fifths', element: <CircleOfFifthsPage /> },
          { path: 'progressions', element: <ProgressionsPage /> },
          { path: 'ear-training', element: <EarTrainingPage /> },
        ],
      },
      { path: 'practice', element: <PracticeLabPage /> },
      { path: 'metronome', element: <Navigate to="/practice?tab=metronome" replace /> },
      { path: 'backing-tracks', element: <BackingTracksPage /> },
      { path: 'backing-tracks/:trackId', element: <TrackDetailPage /> },
      { path: 'jam-studio', element: <JamStudioPage /> },
      { path: 'profile', element: <ProfilePage /> },
      { path: 'settings', element: <SettingsPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);
