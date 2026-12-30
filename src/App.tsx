import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { MouseEvent } from 'react';
import Board from './Board';
import { gameUrl } from './CopyGameLink';
import Icon from './Icon';
import InstallDialog from './InstallDialog';
import SettingsDialog from './SettingsDialog';
import ShareDialog from './ShareDialog';
import WordPracticeDialog from './WordPracticeDialog';
import GameHeader, { RoundTimer } from './components/GameHeader';
import ResultDialog from './components/ResultDialog';
import WordTrail from './components/WordTrail';
import { linkedChallenge } from './game/challenge';
import type { Panel } from './game/engine';
import { useGame } from './hooks/useGame';
import { useInstall } from './hooks/useInstall';
import { createRoundAudio, playEndTone } from './services/audio';
import {
  hasStartedRound, readBoardSide, readLearningMode, readMuted, readSettings,
  rememberStart, saveBoardSide, saveLearningMode, saveMuted, saveSettings,
} from './services/storage';
import type { BoardSide, GameSettings } from './types';

// At short heights the controls share a row with the timer, freeing the full board height.
const shortScreen = window.matchMedia('(max-height: 640px)');
function watchHeight(notify: () => void) {
  shortScreen.addEventListener('change', notify);
  return () => shortScreen.removeEventListener('change', notify);
}

interface RoundProps {
  settings: GameSettings;
  waitForStart: boolean;
  seed?: string;
  boardSide: BoardSide;
  onBoardSideChange: (side: BoardSide) => void;
  learningMode: boolean;
  onLearningModeChange: (enabled: boolean) => void;
  muted: boolean;
  toggleSound: () => void;
  newRound: (settings: GameSettings) => void;
  install: ReturnType<typeof useInstall>;
}

function Round({
  settings, waitForStart, seed, boardSide, onBoardSideChange, learningMode, onLearningModeChange,
  muted, toggleSound, newRound, install,
}: RoundProps) {
  const { state, send, timeLeft, elapsed } = useGame(settings, waitForStart, seed);
  const { phase, panel, found, puzzle } = state;
  const { installed } = install;
  const compact = useSyncExternalStore(watchHeight, () => shortScreen.matches);
  const boardPanel = useRef<HTMLElement>(null);
  const focusOnBegin = useRef(false);
  const ready = phase === 'ready';
  const total = puzzle?.placedWords.length ?? settings.wordCount;
  const dense = total > 8 || puzzle?.placedWords.some(item => item.word.length > 9);
  const won = found.length === total;
  const reviewing = phase === 'reviewing';
  const [finishedSpeaking, setFinishedSpeaking] = useState(false);
  const spellingLastWord = phase === 'won' && learningMode && !muted && !finishedSpeaking;
  const showingResult = phase === 'expired' || (phase === 'won' && !spellingLastWord);
  const [audio] = useState(createRoundAudio);
  const lastFound = found.at(-1);
  const timer = <RoundTimer timeLeft={timeLeft} won={won} />;

  useLayoutEffect(() => {
    if (phase !== 'playing' || !focusOnBegin.current) return;
    focusOnBegin.current = false;
    boardPanel.current?.querySelector<HTMLElement>('[role="gridcell"][tabindex="0"]')?.focus();
  }, [phase]);

  useEffect(() => audio.close, [audio]);
  useEffect(() => {
    if (muted || panel || reviewing) audio.stop();
  }, [audio, muted, panel, reviewing]);

  const announceWord = useEffectEvent((word: string) => {
    if (muted) return;
    if (learningMode) {
      audio.speakAndSpellWord(word, won ? () => {
        setFinishedSpeaking(true);
        audio.playWin();
      } : undefined);
    } else if (won) {
      audio.playWin();
    }
  });
  const announceTimeout = useEffectEvent(() => {
    if (!muted) playEndTone();
  });
  useEffect(() => {
    if (lastFound) announceWord(lastFound.word);
  }, [lastFound]);
  useEffect(() => {
    if (phase === 'expired') announceTimeout();
  }, [phase]);

  useEffect(() => {
    if (panel?.kind === 'install' && installed) {
      send({ type: 'close' });
    }
  }, [panel, installed, send]);

  function begin(event: MouseEvent<HTMLButtonElement>) {
    focusOnBegin.current = event.detail === 0;
    rememberStart();
    send({ type: 'begin' });
  }

  const open = (panel: Panel) => send({ type: 'open', panel });
  const close = () => send({ type: 'close' });
  const review = () => send({ type: 'review' });
  const showSettings = () => open({ kind: 'settings' });
  const replay = () => newRound(settings);
  const finishPractice = useCallback((bonus: number) => {
    send({ type: 'practiceFinished', bonus });
  }, [send]);

  async function shareGame() {
    if (panel) return;
    if (!navigator.share) return open({ kind: 'share-link' });
    open({ kind: 'sharing' });
    try {
      await navigator.share({ title: 'Glow Words', url: gameUrl });
      send({ type: 'shareFinished', fallback: false });
    } catch (error) {
      const canceled = error instanceof DOMException && error.name === 'AbortError';
      send({ type: 'shareFinished', fallback: !canceled });
    }
  }

  return (
    <main className="garden" data-board-side={boardSide} data-size={settings.gridSize}
      data-words={total} data-many={dense || undefined} data-phase={phase}>
      <div className="night-sky" aria-hidden="true">{['G', 'W', 'S', 'A'].map(letter => <i key={letter}>{letter}</i>)}</div>
      <GameHeader timer={compact && timer} muted={muted} installed={installed} toggleSound={toggleSound}
        spellingLastWord={spellingLastWord}
        onShare={shareGame} onSettings={showSettings} onInstall={() => open({ kind: 'install' })} />

      <div className="game-content">
        <section ref={boardPanel} className="board-panel" aria-labelledby="garden-title">
          <div className="board-heading">
            <h2 id="garden-title"><Icon name="spark" />Letter garden</h2>
            <span className="grid-size">{settings.gridSize} × {settings.gridSize}</span>
            {!compact && timer}
          </div>
          {puzzle && <Board puzzle={puzzle} found={found} onFound={item => {
            if (!muted && found.length + 1 === total) audio.prepareWin();
            send({ type: 'found', item });
          }}
            disabled={phase !== 'playing'} />}
          {phase === 'loading' && <div className="loading-board" role="status"><Icon name="spark" />Hiding your words…</div>}
          {phase === 'error' && (
            <div className="loading-board" role="alert">
              <p>We couldn’t fit all the words.</p>
              <button className="primary-button" onClick={showSettings}>Choose another challenge</button>
            </div>
          )}
        </section>
        <WordTrail words={puzzle?.placedWords ?? []} found={found} total={total}
          loading={phase === 'loading'} disabled={ready || reviewing || won || showingResult}
          onBegin={ready ? begin : undefined} onReplay={reviewing ? replay : undefined}
          onPractice={learningMode ? word => open({ kind: 'practice', word }) : undefined} />
      </div>

      {panel?.kind === 'practice' && (
        <WordPracticeDialog word={panel.word.word} acceptedTranscriptions={panel.word.acceptedTranscriptions}
          muted={muted} onComplete={finishPractice} />
      )}
      {showingResult && (
        <ResultDialog won={won} found={found.length} total={total} elapsed={elapsed}
          onReview={review} onReplay={replay} onSettings={() => { review(); showSettings(); }} />
      )}
      {panel?.kind === 'settings' && (
        <SettingsDialog current={settings} boardSide={boardSide} onBoardSideChange={onBoardSideChange}
          learningMode={learningMode} onLearningModeChange={onLearningModeChange}
          onStart={newRound} onDismiss={close} />
      )}
      {panel?.kind === 'share-link' && <ShareDialog onDismiss={close} />}
      {panel?.kind === 'install' && !installed && <InstallDialog install={install} onDismiss={close} />}
    </main>
  );
}

function initialRound() {
  const link = linkedChallenge(new URL(window.location.href));
  return { id: 0, waitForStart: !hasStartedRound(), settings: link?.settings ?? readSettings(), seed: link?.seed };
}

export default function App() {
  const [round, setRound] = useState(initialRound);
  const [muted, setMuted] = useState(readMuted);
  const [learningMode, setLearningMode] = useState(readLearningMode);
  const [boardSide, setBoardSide] = useState(readBoardSide);
  const install = useInstall();

  function newRound(settings: GameSettings) {
    rememberStart();
    saveSettings(settings);
    setRound(previous => ({ id: previous.id + 1, waitForStart: false, settings, seed: undefined }));
  }
  function toggleSound() {
    saveMuted(!muted);
    setMuted(!muted);
  }
  function changeLearningMode(enabled: boolean) {
    saveLearningMode(enabled);
    setLearningMode(enabled);
  }
  function changeBoardSide(side: BoardSide) {
    saveBoardSide(side);
    setBoardSide(side);
  }

  return (
    <Round key={round.id} waitForStart={round.waitForStart} settings={round.settings} seed={round.seed} newRound={newRound} boardSide={boardSide}
      learningMode={learningMode} onLearningModeChange={changeLearningMode}
      onBoardSideChange={changeBoardSide} muted={muted} toggleSound={toggleSound} install={install} />
  );
}
