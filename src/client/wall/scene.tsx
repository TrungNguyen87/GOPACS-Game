import { Auction, Award, Called, Example, Match, Orders, Who } from './boards';
import { HoldBoard, Ready, Result } from './hold';
import { LevelCard, LevelDone } from './levels';
import { Gate, Lobby, Meet, RealWorld, Ringing, Story, Surprise, Warmup } from './pictures';
import { Again, Debate, Question } from './questions';
import type { SceneProps } from './stage';
import { Debrief, Explain, Final } from './talk';

/** The picture of every kind of step. */
export function Scene(props: SceneProps & { joinOrigin: string; online: boolean }) {
  const { kind, stage } = props.view;
  switch (kind) {
    case 'lobby': return <Lobby {...props} />;
    case 'warmup': return <Warmup {...props} />;
    case 'meet': return <Meet {...props} />;
    case 'level': return <LevelCard {...props} />;
    case 'who': return <Who {...props} />;
    case 'auction': return <Auction {...props} />;
    case 'award': return <Award {...props} />;
    case 'call': return stage === 'shown' ? <Called {...props} /> : <Ringing {...props} />;
    case 'question': return <Question {...props} />;
    case 'again': return <Again {...props} />;
    case 'debate': return <Debate {...props} />;
    case 'gate': return <Gate {...props} />;
    case 'surprise': return <Surprise {...props} />;
    case 'order': return stage === 'example' ? <Example {...props} /> : <Orders {...props} />;
    case 'match': return <Match {...props} />;
    case 'hold': return stage === 'ready' ? <Ready {...props} /> : <HoldBoard {...props} />;
    case 'result': return <Result {...props} />;
    case 'story': return <Story {...props} />;
    case 'done': return <LevelDone {...props} />;
    case 'explain': return <Explain {...props} />;
    case 'final': return <Final {...props} />;
    case 'debrief': return <Debrief {...props} />;
    case 'reality': return <RealWorld online={props.online} />;
  }
}
