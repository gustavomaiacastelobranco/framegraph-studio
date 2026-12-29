import React from 'react';
import {Composition, registerRoot} from 'remotion';
import {ReactorScene} from './scene';

registerRoot(() => <Composition id="FrameGraphReactor" component={ReactorScene} width={640} height={360} fps={24} durationInFrames={120} />);
