import React, {useLayoutEffect, useRef, useState} from 'react';
import {AbsoluteFill, cancelRender, continueRender, delayRender, useCurrentFrame, useVideoConfig} from 'remotion';
import {buildScene, makeWebGLRenderer} from './three-scene.mjs';

type SceneState = ReturnType<typeof buildScene>;

export function ReactorScene() {
  const frame = useCurrentFrame();
  const {width, height, fps} = useVideoConfig();
  const canvas = useRef<HTMLCanvasElement>(null);
  const state = useRef<SceneState | null>(null);
  const [handle] = useState(() => delayRender('Initialize the Three.js renderer'));

  useLayoutEffect(() => {
    if (!canvas.current) { cancelRender(new Error('Missing canvas')); return; }
    try { state.current = buildScene(makeWebGLRenderer(canvas.current), width, height, fps); } catch (error) {
      cancelRender(error instanceof Error ? error : new Error(String(error)));
      return;
    }
    return () => { state.current?.dispose(); state.current = null; };
  }, [width, height, fps]);

  useLayoutEffect(() => {
    if (state.current) {
      state.current.draw(frame);
      continueRender(handle);
    }
  }, [frame, handle, width, height, fps]);

  return <AbsoluteFill style={{backgroundColor: '#0b121d'}}>
    <canvas ref={canvas} width={width} height={height} style={{display: 'block', width: '100%', height: '100%'}} />
    <div style={{position:'absolute',top:20,left:22,color:'#c7fff0',font:'600 15px monospace',letterSpacing:2}}>FRAMEGRAPH / 01</div>
    <div style={{position:'absolute',bottom:20,left:22,color:'#92acba',font:'12px monospace',letterSpacing:1}}>REACTOR STUDY &middot; 24 FPS</div>
  </AbsoluteFill>;
}
