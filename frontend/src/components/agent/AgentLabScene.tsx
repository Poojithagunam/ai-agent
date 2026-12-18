import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { AgentCompanionState } from '../../types/agent';

interface AgentLabSceneProps {
  agentState: AgentCompanionState;
  className?: string;
}

const STATE_HEX: Record<AgentCompanionState, number> = {
  IDLE: 0x10b981,
  THINKING: 0x8b5cf6,
  PLANNING: 0xd4a853,
  CODING: 0xa855f7,
  EXECUTING: 0x22d3ee,
  SUCCESS: 0x34d399,
  ERROR: 0xf43f5e,
  SLEEPING: 0x475569,
};

export const AgentLabScene: React.FC<AgentLabSceneProps> = ({ agentState, className = '' }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef<AgentCompanionState>(agentState);

  useEffect(() => {
    stateRef.current = agentState;
  }, [agentState]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer | null = null;
    let animationId = 0;

    try {
      const scene = new THREE.Scene();
      const width = container.clientWidth || 600;
      const height = container.clientHeight || 360;

      const camera = new THREE.PerspectiveCamera(48, width / height, 0.1, 100);
      camera.position.set(0, 1.2, 6.2);

      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
      renderer.setSize(width, height);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
      container.appendChild(renderer.domElement);

      // Orbital holographic grid rings
      const ringGeo1 = new THREE.TorusGeometry(2.35, 0.015, 8, 96);
      const ringMat1 = new THREE.MeshBasicMaterial({
        color: STATE_HEX[stateRef.current],
        transparent: true,
        opacity: 0.35,
      });
      const ring1 = new THREE.Mesh(ringGeo1, ringMat1);
      ring1.rotation.x = Math.PI / 2.4;
      scene.add(ring1);

      const ringGeo2 = new THREE.TorusGeometry(1.75, 0.012, 8, 80);
      const ringMat2 = new THREE.MeshBasicMaterial({
        color: 0x8b5cf6,
        transparent: true,
        opacity: 0.25,
      });
      const ring2 = new THREE.Mesh(ringGeo2, ringMat2);
      ring2.rotation.x = Math.PI / 2.1;
      ring2.rotation.y = 0.4;
      scene.add(ring2);

      // Floating holographic particles
      const particleCount = 110;
      const positions = new Float32Array(particleCount * 3);
      for (let i = 0; i < particleCount; i++) {
        const angle = (i / particleCount) * Math.PI * 2 * 3;
        const radius = 1.4 + Math.random() * 2.5;
        positions[i * 3] = Math.cos(angle) * radius;
        positions[i * 3 + 1] = (Math.random() - 0.5) * 2.8;
        positions[i * 3 + 2] = Math.sin(angle) * radius;
      }

      const particleGeo = new THREE.BufferGeometry();
      particleGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const particleMat = new THREE.PointsMaterial({
        color: STATE_HEX[stateRef.current],
        size: 0.045,
        transparent: true,
        opacity: 0.65,
      });
      const particles = new THREE.Points(particleGeo, particleMat);
      scene.add(particles);

      const handleResize = () => {
        if (!container || !renderer) return;
        const w = container.clientWidth || 600;
        const h = container.clientHeight || 360;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      };

      window.addEventListener('resize', handleResize);

      const clock = new THREE.Clock();
      const targetColor = new THREE.Color();

      const animate = () => {
        animationId = window.requestAnimationFrame(animate);
        const dt = clock.getDelta();
        const st = stateRef.current;
        const speedMult =
          st === 'SLEEPING' ? 0.2 : st === 'EXECUTING' || st === 'CODING' ? 2.1 : st === 'THINKING' ? 1.6 : 0.7;

        ring1.rotation.z += dt * 0.28 * speedMult;
        ring2.rotation.z -= dt * 0.35 * speedMult;
        particles.rotation.y += dt * 0.16 * speedMult;

        targetColor.setHex(STATE_HEX[st]);
        ringMat1.color.lerp(targetColor, 0.06);
        particleMat.color.lerp(targetColor, 0.06);

        renderer?.render(scene, camera);
      };

      animate();

      return () => {
        window.removeEventListener('resize', handleResize);
        window.cancelAnimationFrame(animationId);
        ringGeo1.dispose();
        ringMat1.dispose();
        ringGeo2.dispose();
        ringMat2.dispose();
        particleGeo.dispose();
        particleMat.dispose();
        if (renderer) {
          renderer.dispose();
          if (renderer.domElement.parentNode === container) {
            container.removeChild(renderer.domElement);
          }
        }
      };
    } catch {
      // Graceful fallback if WebGL is unavailable in headless/constrained environments
      return undefined;
    }
  }, []);

  return <div ref={containerRef} className={`pointer-events-none ${className}`} aria-hidden="true" />;
};
