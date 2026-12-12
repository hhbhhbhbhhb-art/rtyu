import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { CareerState } from '../../types/career';
import { getClubById } from '../../engine/careerLogic';
import {
  animatePlayerRig,
  createLuxuryCarModel,
  createPlayerModel,
} from '../../three/models';
import { createStudioRenderer } from '../../three/rendererSetup';
import { createJerseyBackTexture, createTvBroadcastTexture } from '../../three/textures';
import { readGamepadSnapshot, tryUnlockOrientation, useDeviceMode } from '../../engine/deviceControl';
import {
  DeviceSwitcherCompact,
  VirtualJoystick,
} from '../DeviceControlSelector';
import { soundFX } from '../../utils/audio';

interface House3DProps {
  career: CareerState;
  onExit: () => void;
  onOpenPhone: () => void;
  onTrainSon?: () => void;
}

const _moveVec = new THREE.Vector3();

export default function House3D({ career, onExit, onOpenPhone, onTrainSon }: House3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [deviceMode] = useDeviceMode();
  const [tvOpen, setTvOpen] = useState(false);
  const [trophyInspectorOpen, setTrophyInspectorOpen] = useState(false);
  const [tvChannel, setTvChannel] = useState<'news' | 'analysis' | 'standings'>('news');
  const [roomPreset, setRoomPreset] = useState<'free' | 'tv' | 'trophies' | 'garage'>('free');
  const [nearZone, setNearZone] = useState<'none' | 'tv' | 'phone' | 'trophies'>('none');

  useEffect(() => {
    tryUnlockOrientation();
  }, [deviceMode]);

  const activeHouse =
    career.properties.find((p) => p.id === career.activeHouseId) ?? career.properties[0];
  const ownedCar = [...career.cars].reverse().find((c) => c.owned) ?? null;

  const moveRef = useRef({ x: 0, z: 0, preset: 'free' as typeof roomPreset });
  moveRef.current.preset = roomPreset;

  const callbacksRef = useRef({ onOpenPhone });
  callbacksRef.current = { onOpenPhone };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const { renderer, isSoftwareGl, setupEnvironment, afterDraw } = createStudioRenderer(container);
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const club = getClubById(career.contract.clubId);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0c121e');
    scene.fog = new THREE.Fog('#0c121e', 16, 48);
    setupEnvironment(scene);

    const initAspect = (container.clientWidth || 1000) / Math.max(1, container.clientHeight || 600);
    const camera = new THREE.PerspectiveCamera(
      initAspect < 1 ? 64 : 52,
      initAspect,
      0.1,
      90
    );
    camera.position.set(0, 3.2, 6.2);

    const hemi = new THREE.HemisphereLight('#fde68a', '#1e293b', 0.85);
    scene.add(hemi);

    const warmCeiling = new THREE.PointLight('#fff3d6', 28, 24, 1.5);
    warmCeiling.position.set(0, 4.4, 0);
    warmCeiling.castShadow = !isSoftwareGl;
    scene.add(warmCeiling);

    const accentLamp = new THREE.DirectionalLight('#bae6fd', 1.1);
    accentLamp.position.set(8, 7, 10);
    scene.add(accentLamp);

    const tierScale = activeHouse.tier >= 3 ? 1.28 : activeHouse.tier === 2 ? 1.12 : 1.0;
    const roomW = 15 * tierScale;
    const roomD = 12.5 * tierScale;

    const driveway = new THREE.Mesh(
      new THREE.PlaneGeometry(52, 52),
      new THREE.MeshStandardMaterial({ color: '#14202e', roughness: 0.9 })
    );
    driveway.rotation.x = -Math.PI / 2;
    driveway.position.y = -0.05;
    driveway.receiveShadow = true;
    scene.add(driveway);

    const floorMat = new THREE.MeshStandardMaterial({
      color: activeHouse.tier >= 3 ? '#d6cfc2' : '#6b4c35',
      roughness: activeHouse.tier >= 3 ? 0.22 : 0.55,
      metalness: activeHouse.tier >= 3 ? 0.1 : 0.02,
    });
    const floor = new THREE.Mesh(new THREE.BoxGeometry(roomW, 0.16, roomD), floorMat);
    floor.position.y = -0.08;
    floor.receiveShadow = true;
    scene.add(floor);

    const rug = new THREE.Mesh(
      new THREE.BoxGeometry(5.8, 0.04, 4.2),
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.92 })
    );
    rug.position.set(0, 0.02, -0.5);
    rug.receiveShadow = true;
    scene.add(rug);

    const wallMat = new THREE.MeshStandardMaterial({
      color: activeHouse.tier >= 3 ? '#f1efe9' : '#e2e8f0',
      roughness: 0.82,
    });
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(roomW, 4.8, 0.3), wallMat);
    backWall.position.set(0, 2.4, -roomD / 2);
    backWall.receiveShadow = true;

    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.3, 4.8, roomD), wallMat);
    leftWall.position.set(-roomW / 2, 2.4, 0);

    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.3, 4.8, roomD), wallMat);
    rightWall.position.set(roomW / 2, 2.4, 0);

    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#bae6fd',
      transparent: true,
      opacity: 0.22,
      roughness: 0.08,
      depthWrite: false,
    });
    const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(roomW - 2, 3.8, 0.08), glassMat);
    frontGlass.position.set(0, 2.1, roomD / 2);
    scene.add(backWall, leftWall, rightWall, frontGlass);

    // Career Jerseys Gallery on Right Wall (shows every club represented!)
    const clubHistory =
      career.careerClubIds && career.careerClubIds.length > 0
        ? career.careerClubIds.slice(-4)
        : [club.id];
    const galleryHeader = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.2, Math.max(1.8, clubHistory.length * 1.45)),
      new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.5, roughness: 0.35 })
    );
    galleryHeader.position.set(roomW / 2 - 0.22, 3.35, -0.4);
    scene.add(galleryHeader);

    clubHistory.forEach((cid, idx) => {
      const hClub = getClubById(cid);
      const zOffset = -((clubHistory.length - 1) * 1.35) / 2 + idx * 1.35 - 0.4;
      const frame = new THREE.Mesh(
        new THREE.BoxGeometry(0.1, 1.35, 1.05),
        new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.35 })
      );
      frame.position.set(roomW / 2 - 0.22, 2.35, zOffset);
      const art = new THREE.Mesh(
        new THREE.PlaneGeometry(0.88, 1.12),
        new THREE.MeshStandardMaterial({
          map: createJerseyBackTexture(
            hClub.primaryColor,
            hClub.secondaryColor,
            career.contract.jerseyNumber,
            maxAniso
          ),
          roughness: 0.55,
        })
      );
      art.rotation.y = -Math.PI / 2;
      art.position.set(roomW / 2 - 0.28, 2.35, zOffset);
      scene.add(frame, art);
    });

    // Living Room Sofa
    const sofaGroup = new THREE.Group();
    const sofaMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.78 });
    const sofaBase = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.55, 1.35), sofaMat);
    sofaBase.position.y = 0.28;
    sofaBase.castShadow = true;
    const sofaBack = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.85, 0.28), sofaMat);
    sofaBack.position.set(0, 0.72, 0.54);
    const armL = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.7, 1.35), sofaMat);
    armL.position.set(-1.95, 0.45, 0);
    const armR = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.7, 1.35), sofaMat);
    armR.position.set(1.95, 0.45, 0);
    sofaGroup.add(sofaBase, sofaBack, armL, armR);
    sofaGroup.position.set(0, 0, 1.1);
    scene.add(sofaGroup);

    // Coffee Table + Interactive 3D Smartphone
    const tableTop = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 0.1, 1.0),
      new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.2, metalness: 0.4 })
    );
    tableTop.position.set(0, 0.45, -0.5);
    tableTop.castShadow = true;
    scene.add(tableTop);

    const phoneGroup = new THREE.Group();
    const phoneBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.03, 0.42),
      new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.8, roughness: 0.2 })
    );
    const phoneScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.2, 0.36),
      new THREE.MeshStandardMaterial({
        color: '#38bdf8',
        emissive: '#0284c7',
        emissiveIntensity: 1.2,
      })
    );
    phoneScreen.rotation.x = -Math.PI / 2;
    phoneScreen.position.y = 0.017;
    phoneGroup.add(phoneBody, phoneScreen);
    phoneGroup.position.set(0.45, 0.52, -0.45);
    phoneGroup.rotation.y = -0.35;
    phoneGroup.userData.interact = 'phone';
    scene.add(phoneGroup);

    // Wall-mounted Smart TV
    const tvConsole = new THREE.Mesh(
      new THREE.BoxGeometry(4.8, 0.65, 0.7),
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.45 })
    );
    tvConsole.position.set(0, 0.325, -roomD / 2 + 0.6);
    scene.add(tvConsole);

    const tvBezel = new THREE.Mesh(
      new THREE.BoxGeometry(4.2, 2.35, 0.12),
      new THREE.MeshStandardMaterial({ color: '#020617', roughness: 0.3, metalness: 0.6 })
    );
    tvBezel.position.set(0, 2.35, -roomD / 2 + 0.24);
    scene.add(tvBezel);

    const latestNews = career.news[0]?.headline ?? `متابعة أخبار ${club.leagueName}`;
    const tvTex = createTvBroadcastTexture(
      latestNews,
      `${career.profile.fullName} · ${club.name} · التقييم ${career.ovr}`,
      '#10b981',
      maxAniso
    );
    const tvScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(3.96, 2.12),
      new THREE.MeshStandardMaterial({
        map: tvTex,
        emissive: '#ffffff',
        emissiveMap: tvTex,
        emissiveIntensity: 0.75,
      })
    );
    tvScreen.position.set(0, 2.35, -roomD / 2 + 0.31);
    tvScreen.userData.interact = 'tv';
    scene.add(tvScreen);

    // --- 3D TROPHY & LEGACY WING (Left Wall Composite Cabinet) ---
    const trophyRoomGroup = new THREE.Group();
    const wingX = -roomW / 2 + 0.85;
    trophyRoomGroup.position.set(wingX, 0, -0.4);

    // Red-gold VIP carpet under trophy showcase
    const vipCarpet = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 0.03, 6.2),
      new THREE.MeshStandardMaterial({ color: '#451a03', roughness: 0.85 })
    );
    vipCarpet.position.set(0.35, 0.015, 0);
    trophyRoomGroup.add(vipCarpet);

    // Marble Base Showcase Plinth + Backlit Slate Panel
    const plinthMat = new THREE.MeshStandardMaterial({
      color: '#0f172a',
      roughness: 0.22,
      metalness: 0.45,
    });
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.05, 5.8), plinthMat);
    shelf.position.set(-0.2, 0.525, 0);
    shelf.castShadow = true;
    shelf.receiveShadow = true;
    shelf.userData.interact = 'trophies';
    trophyRoomGroup.add(shelf);

    // Illuminated Golden Trim + Backboard
    const backboard = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 2.4, 5.8),
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.4 })
    );
    backboard.position.set(-0.62, 2.2, 0);
    backboard.userData.interact = 'trophies';
    trophyRoomGroup.add(backboard);

    const trimStrip = new THREE.Mesh(
      new THREE.BoxGeometry(0.98, 0.06, 5.82),
      new THREE.MeshStandardMaterial({
        color: '#f59e0b',
        emissive: '#d97706',
        emissiveIntensity: 0.85,
        metalness: 0.8,
        roughness: 0.2,
      })
    );
    trimStrip.position.set(-0.2, 1.06, 0);
    trophyRoomGroup.add(trimStrip);

    // Dedicated warm accent light inside the trophy showcase
    const trophySpot = new THREE.PointLight('#fde047', 12, 9, 1.6);
    trophySpot.position.set(0.9, 3.1, 0);
    trophyRoomGroup.add(trophySpot);

    const goldMat = new THREE.MeshPhysicalMaterial({
      color: '#facc15',
      metalness: 0.95,
      roughness: 0.14,
      clearcoat: 0.85,
    });
    const silverMat = new THREE.MeshPhysicalMaterial({
      color: '#e2e8f0',
      metalness: 0.92,
      roughness: 0.16,
      clearcoat: 0.75,
    });

    const cupPoints = [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.18, 0),
      new THREE.Vector2(0.08, 0.18),
      new THREE.Vector2(0.24, 0.42),
      new THREE.Vector2(0.26, 0.62),
      new THREE.Vector2(0.18, 0.62),
      new THREE.Vector2(0.16, 0.44),
      new THREE.Vector2(0, 0.35),
    ];
    const cupGeo = new THREE.LatheGeometry(cupPoints, 20);
    const pedGeo = new THREE.BoxGeometry(0.42, 0.14, 0.42);
    const ballGeo = new THREE.IcosahedronGeometry(0.22, 1);

    const displayItems = career.trophies.slice(0, 6);
    if (displayItems.length === 0) {
      // Starter placeholder mini-pedestal until first trophy is won
      const starterBase = new THREE.Mesh(pedGeo, plinthMat);
      starterBase.position.set(-0.18, 1.15, 0);
      const starterCup = new THREE.Mesh(cupGeo, silverMat);
      starterCup.scale.setScalar(0.55);
      starterCup.position.set(-0.18, 1.22, 0);
      starterCup.userData.interact = 'trophies';
      trophyRoomGroup.add(starterBase, starterCup);
    } else {
      displayItems.forEach((tr, i) => {
        const zSlot = -((displayItems.length - 1) * 0.86) / 2 + i * 0.86;
        const itemGroup = new THREE.Group();
        itemGroup.position.set(-0.18, 1.09, zSlot);

        const base = new THREE.Mesh(pedGeo, plinthMat);
        base.position.y = 0.07;
        itemGroup.add(base);

        if (tr.type === 'individual') {
          // Golden Ball / Individual Star Pedestal
          const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.12, 0.26, 12), plinthMat);
          stem.position.y = 0.25;
          const orb = new THREE.Mesh(ballGeo, goldMat);
          orb.position.y = 0.54;
          orb.userData.interact = 'trophies';
          itemGroup.add(stem, orb);
        } else {
          // Championship Cup (Gold for League/WC/Continental, Silver for Cup)
          const cup = new THREE.Mesh(
            cupGeo,
            tr.type === 'cup' ? silverMat : goldMat
          );
          cup.position.y = 0.14;
          cup.scale.setScalar(tr.type === 'international' || tr.type === 'continental' ? 1.15 : 0.95);
          cup.userData.interact = 'trophies';
          itemGroup.add(cup);
        }

        trophyRoomGroup.add(itemGroup);
      });
    }

    // Wall-mounted framed club jersey inside trophy wing too
    const wingJerseyFrame = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 1.15, 0.95),
      new THREE.MeshStandardMaterial({ color: '#020617', roughness: 0.35 })
    );
    wingJerseyFrame.position.set(-0.55, 2.55, 0);
    const wingJerseyArt = new THREE.Mesh(
      new THREE.PlaneGeometry(0.76, 0.95),
      new THREE.MeshStandardMaterial({
        map: createJerseyBackTexture(
          club.primaryColor,
          club.secondaryColor,
          career.contract.jerseyNumber,
          maxAniso
        ),
        roughness: 0.55,
      })
    );
    wingJerseyArt.rotation.y = Math.PI / 2;
    wingJerseyArt.position.set(-0.5, 2.55, 0);
    trophyRoomGroup.add(wingJerseyFrame, wingJerseyArt);

    scene.add(trophyRoomGroup);

    if (ownedCar) {
      const carModel = createLuxuryCarModel(ownedCar.colorHex);
      carModel.position.set(0, 0, roomD / 2 + 4.4);
      carModel.rotation.y = Math.PI * 0.22;
      scene.add(carModel);
    }

    if (career.family.maritalStatus === 'married') {
      const spouseRig = createPlayerModel({
        appearance: {
          skinTone: '#e8be9e',
          hairStyle: 'long',
          hairColor: '#27272a',
          facialHair: 'none',
          bootColor: '#f43f5e',
        },
        primaryColor: '#ec4899',
        secondaryColor: '#f8fafc',
        jerseyNumber: 1,
        heightCm: 168,
        maxAniso,
      });
      spouseRig.root.position.set(3.2, 0, 0.2);
      spouseRig.root.rotation.y = -0.6;
      scene.add(spouseRig.root);
    }

    career.family.children.forEach((child, idx) => {
      const childRig = createPlayerModel({
        appearance: {
          skinTone: career.profile.appearance.skinTone,
          hairStyle: child.gender === 'boy' ? 'short' : 'long',
          hairColor: career.profile.appearance.hairColor,
          facialHair: 'none',
          bootColor: '#10b981',
        },
        primaryColor: club.primaryColor,
        secondaryColor: club.secondaryColor,
        jerseyNumber: career.contract.jerseyNumber,
        heightCm: Math.min(176, 115 + child.age * 4),
        maxAniso,
      });
      const scale = THREE.MathUtils.clamp(0.55 + child.age * 0.03, 0.55, 0.96);
      childRig.root.scale.setScalar(scale);
      childRig.root.position.set(-2.8 + idx * 1.4, 0, -1.6);
      childRig.root.rotation.y = 0.5;
      scene.add(childRig.root);
    });

    const playerRig = createPlayerModel({
      appearance: career.profile.appearance,
      primaryColor: '#0f172a',
      secondaryColor: '#334155',
      jerseyNumber: career.contract.jerseyNumber,
      heightCm: career.profile.heightCm,
      maxAniso,
    });
    playerRig.root.position.set(0, 0, 3.2);
    playerRig.root.rotation.y = Math.PI;
    scene.add(playerRig.root);

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const clickables = [tvScreen, phoneBody, phoneScreen, shelf, backboard];
    const onCanvasClick = (e: MouseEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(clickables, false);
      if (hits.length > 0) {
        const target = hits[0].object.userData.interact;
        if (target === 'tv') {
          setRoomPreset('tv');
          setTvOpen(true);
          soundFX.playChime();
        } else if (target === 'phone') {
          callbacksRef.current.onOpenPhone();
        } else if (target === 'trophies') {
          setRoomPreset('trophies');
          setTrophyInspectorOpen(true);
          soundFX.playChime();
        }
      }
    };
    renderer.domElement.addEventListener('click', onCanvasClick);

    const keys: Record<string, boolean> = {};
    const onKeyDown = (e: KeyboardEvent) => {
      keys[e.code] = true;
      if (e.code === 'KeyE') {
        if (playerRig.root.position.distanceTo(tvConsole.position) < 4.5) {
          setTvOpen((v) => !v);
          soundFX.playChime();
        } else if (playerRig.root.position.distanceTo(trophyRoomGroup.position) < 4.2) {
          setTrophyInspectorOpen((v) => !v);
          soundFX.playChime();
        }
      } else if (e.code === 'KeyF') {
        callbacksRef.current.onOpenPhone();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keys[e.code] = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    const onResize = () => {
      if (!container) return;
      const aspect = (container.clientWidth || 1000) / Math.max(1, container.clientHeight || 600);
      camera.aspect = aspect;
      camera.fov = aspect < 1 ? 64 : 52;
      camera.updateProjectionMatrix();
      renderer.setSize(container.clientWidth || 1000, container.clientHeight || 600);
    };
    window.addEventListener('resize', onResize);

    if (!isSoftwareGl) renderer.compile(scene, camera);

    const clock = new THREE.Clock();
    let frameId = 0;
    let alive = true;
    let curVelX = 0;
    let curVelZ = 0;

    const prevPad = { interact: false, phone: false };
    const tick = () => {
      if (!alive) return;
      const dt = Math.min(clock.getDelta(), 0.055);
      const elapsed = clock.elapsedTime;

      const gpNow = readGamepadSnapshot();
      if (gpNow.connected) {
        if (gpNow.pass && !prevPad.interact && playerRig.root.position.distanceTo(tvConsole.position) < 4.5) {
          setTvOpen((v) => !v);
          soundFX.playChime();
        }
        if (gpNow.through && !prevPad.phone) {
          callbacksRef.current.onOpenPhone();
        }
      }
      prevPad.interact = gpNow.pass;
      prevPad.phone = gpNow.through;

      let mx = moveRef.current.x + gpNow.moveX;
      let mz = moveRef.current.z + gpNow.moveZ;
      if (keys['KeyA'] || keys['ArrowLeft']) mx -= 1;
      if (keys['KeyD'] || keys['ArrowRight']) mx += 1;
      if (keys['KeyW'] || keys['ArrowUp']) mz -= 1;
      if (keys['KeyS'] || keys['ArrowDown']) mz += 1;

      if (Math.abs(mx) > 0.08 || Math.abs(mz) > 0.08) {
        _moveVec.set(mx, 0, mz);
        if (_moveVec.length() > 1) _moveVec.normalize();
        const targetSpeed = 4.9;
        curVelX = THREE.MathUtils.damp(curVelX, _moveVec.x * targetSpeed, 12, dt);
        curVelZ = THREE.MathUtils.damp(curVelZ, _moveVec.z * targetSpeed, 12, dt);
        if (moveRef.current.preset !== 'free') setRoomPreset('free');
      } else {
        curVelX = THREE.MathUtils.damp(curVelX, 0, 14, dt);
        curVelZ = THREE.MathUtils.damp(curVelZ, 0, 14, dt);
      }

      const speed = Math.hypot(curVelX, curVelZ);
      if (speed > 0.06) {
        playerRig.root.position.x = THREE.MathUtils.clamp(
          playerRig.root.position.x + curVelX * dt,
          -roomW / 2 + 1.6,
          roomW / 2 - 1.1
        );
        playerRig.root.position.z = THREE.MathUtils.clamp(
          playerRig.root.position.z + curVelZ * dt,
          -roomD / 2 + 1.4,
          roomD / 2 - 1.1
        );
        const targetYaw = Math.atan2(curVelX, curVelZ);
        let diff = targetYaw - playerRig.root.rotation.y;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        playerRig.root.rotation.y += diff * Math.min(1, dt * 12);
      }

      animatePlayerRig(playerRig, speed, elapsed, 0);

      const distPhone = playerRig.root.position.distanceTo(phoneGroup.position);
      const distTv = playerRig.root.position.distanceTo(tvConsole.position);
      const distTrophies = playerRig.root.position.distanceTo(trophyRoomGroup.position);
      if (distPhone < 2.4) setNearZone('phone');
      else if (distTv < 4.5) setNearZone('tv');
      else if (distTrophies < 4.2) setNearZone('trophies');
      else setNearZone('none');

      const p = moveRef.current.preset;
      if (p === 'tv') {
        camera.position.x = THREE.MathUtils.damp(camera.position.x, 0, 4, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, 2.2, 4, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, 1.5, 4, dt);
        camera.lookAt(0, 2.2, -roomD / 2);
      } else if (p === 'trophies') {
        camera.position.x = THREE.MathUtils.damp(camera.position.x, wingX + 3.9, 4.5, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, 2.2, 4.5, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, -0.35, 4.5, dt);
        camera.lookAt(wingX - 0.3, 1.75, -0.4);
      } else if (p === 'garage') {
        camera.position.x = THREE.MathUtils.damp(camera.position.x, 3.8, 4, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, 2.3, 4, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, roomD / 2 + 0.5, 4, dt);
        camera.lookAt(0, 0.8, roomD / 2 + 4.4);
      } else {
        camera.position.x = THREE.MathUtils.damp(camera.position.x, playerRig.root.position.x * 0.7, 4, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, 3.3, 4, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, playerRig.root.position.z + 4.8, 4, dt);
        camera.lookAt(playerRig.root.position.x, 1.15, playerRig.root.position.z - 2.2);
      }

      renderer.render(scene, camera);
      if (isSoftwareGl) frameId = afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    tick();

    return () => {
      alive = false;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      renderer.domElement.removeEventListener('click', onCanvasClick);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('resize', onResize);
      renderer.dispose();
    };
  }, [career, activeHouse, ownedCar]);

  const club = getClubById(career.contract.clubId);
  const sortedTable = [...career.standings].sort((a, b) => b.points - a.points);
  const youthChildren = career.family.children.filter((c) => c.age >= 6);
  const representedClubs = (career.careerClubIds && career.careerClubIds.length > 0
    ? career.careerClubIds
    : [career.contract.clubId]
  ).map((id) => getClubById(id));

  return (
    <div className="relative w-full h-screen bg-[#0c121e] overflow-hidden select-none">
      <div ref={mountRef} className="w-full h-full cursor-pointer" />

      {/* Top Info Bar */}
      <div className="absolute top-2.5 sm:top-4 inset-x-2.5 sm:inset-x-4 flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2 pointer-events-none">
        <div className="pointer-events-auto bg-[#0b1320]/92 border border-slate-700 rounded-xl px-3 sm:px-4 py-2 sm:py-2.5">
          <div className="text-[11px] sm:text-xs text-emerald-400 font-semibold">المنزل التفاعلي ثلاثي الأبعاد</div>
          <div className="text-sm sm:text-base font-bold text-white truncate">{activeHouse.name}</div>
          <div className="text-[11px] sm:text-xs text-slate-400 truncate">
            {career.family.maritalStatus === 'married'
              ? `العائلة: ${career.family.spouseName} (${career.family.children.length} أبناء)`
              : 'سكن خاص'}{' '}
            {ownedCar ? `· السيارة: ${ownedCar.name}` : ''}
          </div>
        </div>

        <div className="pointer-events-auto flex flex-wrap items-center gap-1.5 sm:gap-2">
          <DeviceSwitcherCompact compact />
          <button
            onClick={onOpenPhone}
            className="min-h-[38px] px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs sm:text-sm font-semibold whitespace-nowrap"
          >
            الجوال ({career.agentMessages.filter((m) => !m.read).length})
          </button>
          <button
            onClick={onExit}
            className="min-h-[38px] px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg bg-[#0b1320]/92 border border-slate-700 hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold whitespace-nowrap"
          >
            عودة للمسيرة
          </button>
        </div>
      </div>

      {/* Proximity Context Hint */}
      {nearZone !== 'none' && !tvOpen && !trophyInspectorOpen && (
        <div className="pointer-events-none absolute top-32 sm:top-24 left-1/2 -translate-x-1/2 w-[92vw] max-w-md text-center px-4 py-2 rounded-xl bg-[#0b1320]/95 border border-emerald-500/50 text-[11px] sm:text-xs font-bold text-emerald-300">
          {nearZone === 'tv'
            ? 'أنت أمام التلفاز الذكي — اضغط [E] أو انقر الشاشة لمشاهدة التحليلات الرياضية'
            : nearZone === 'phone'
              ? 'الهاتف الجوال على الطاولة — اضغط [F] أو انقر الهاتف لفتح تطبيقاتك'
              : 'أنت في غرفة الجوائز 3D — اضغط [E] أو انقر الخزانة لاستعراض الكؤوس والقمصان'}
        </div>
      )}

      {/* Youth Son Heritage Quick Card when Teen/Child is present */}
      {youthChildren.length > 0 && !tvOpen && !trophyInspectorOpen && (
        <div className="hidden md:block absolute top-28 left-4 bg-[#0b1320]/92 border border-indigo-500/40 rounded-xl px-3.5 py-2.5 max-w-[230px] space-y-1">
          <div className="text-[11px] text-indigo-300 font-bold">إرث الموهبة داخل المنزل</div>
          {youthChildren.map((ch) => (
            <div key={ch.id} className="text-xs text-slate-200">
              {ch.name} ({ch.age}س) · تقييم {ch.youthRating} · شغف {ch.footballPassion}%
            </div>
          ))}
        </div>
      )}

      {/* Bottom Interactive Dock or Mobile Virtual Joystick */}
      {deviceMode === 'mobile' ? (
        <div className="pointer-events-none fixed inset-x-2.5 sm:inset-x-4 bottom-2.5 sm:bottom-3 flex items-end justify-between gap-2 z-30">
          <div className="pointer-events-auto shrink-0">
            <VirtualJoystick
              label="تحرك بالمنزل"
              size={84}
              onVector={(x, z) => {
                moveRef.current.x = x;
                moveRef.current.z = z;
              }}
            />
          </div>
          <div
            onPointerDown={(e) => e.stopPropagation()}
            className="pointer-events-auto grid grid-cols-2 sm:flex sm:flex-wrap justify-end gap-1.5 max-w-[62vw]"
          >
            <button
              type="button"
              onClick={() => setRoomPreset('free')}
              className={`min-h-[38px] px-2.5 py-1.5 rounded-xl text-[11px] sm:text-xs font-bold ${
                roomPreset === 'free' ? 'bg-emerald-600 text-white' : 'bg-[#0b1320]/90 border border-slate-700 text-slate-200'
              }`}
            >
              تجول حر
            </button>
            <button
              type="button"
              onClick={() => {
                setRoomPreset('tv');
                setTvOpen(true);
                soundFX.playChime();
              }}
              className="min-h-[38px] px-2.5 py-1.5 rounded-xl text-[11px] sm:text-xs font-bold bg-amber-500 text-slate-950"
            >
              التلفاز
            </button>
            <button
              type="button"
              onClick={onOpenPhone}
              className="min-h-[38px] px-2.5 py-1.5 rounded-xl text-[11px] sm:text-xs font-bold bg-sky-600 text-white"
            >
              الجوال
            </button>
            <button
              type="button"
              onClick={() => {
                setRoomPreset('trophies');
                setTrophyInspectorOpen(true);
                soundFX.playChime();
              }}
              className="min-h-[38px] px-2.5 py-1.5 rounded-xl text-[11px] sm:text-xs font-bold bg-amber-600/25 border border-amber-500/50 text-amber-200"
            >
              غرفة الجوائز ({career.trophies.length})
            </button>
            {ownedCar && (
              <button
                type="button"
                onClick={() => setRoomPreset('garage')}
                className="min-h-[38px] px-2.5 py-1.5 rounded-xl text-[11px] sm:text-xs font-bold bg-slate-800 text-slate-200"
              >
                السيارة
              </button>
            )}
            {career.family.children.some((c) => c.age >= 6) && onTrainSon && (
              <button
                type="button"
                onClick={onTrainSon}
                className="min-h-[38px] px-2.5 py-1.5 rounded-xl text-[11px] sm:text-xs font-bold bg-indigo-600 text-white"
              >
                تدريب الابن
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 bg-[#0b1320]/92 border border-slate-700 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-center gap-3 max-w-[95vw]">
          <button
            onClick={() => setRoomPreset('free')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
              roomPreset === 'free' ? 'bg-emerald-600 text-white' : 'bg-slate-800 text-slate-300'
            }`}
          >
            تجول حر
          </button>
          <button
            onClick={() => {
              setRoomPreset('tv');
              setTvOpen(true);
              soundFX.playChime();
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
              tvOpen ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
            }`}
          >
            تشغيل التلفاز ({deviceMode === 'gamepad' ? 'A' : 'E'})
          </button>
          <button
            onClick={onOpenPhone}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-sky-700 hover:bg-sky-600 text-white"
          >
            فتح الجوال ({deviceMode === 'gamepad' ? 'Y' : 'F'})
          </button>
          <button
            onClick={() => {
              setRoomPreset('trophies');
              setTrophyInspectorOpen(true);
              soundFX.playChime();
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
              roomPreset === 'trophies'
                ? 'bg-amber-500 text-slate-950'
                : 'bg-amber-600/20 border border-amber-500/40 text-amber-200 hover:bg-amber-600/30'
            }`}
          >
            غرفة الجوائز ({career.trophies.length})
          </button>
          {ownedCar && (
            <button
              onClick={() => setRoomPreset('garage')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                roomPreset === 'garage' ? 'bg-emerald-600 text-white' : 'bg-slate-800 text-slate-300'
              }`}
            >
              السيارة
            </button>
          )}
          {career.family.children.some((c) => c.age >= 6) && onTrainSon && (
            <button
              onClick={onTrainSon}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white"
            >
              متابعة موهبة ابنك
            </button>
          )}
        </div>
      )}

      {/* Trophy Room Inspector Modal */}
      {trophyInspectorOpen && (
        <div className="absolute inset-0 bg-black/75 flex items-center justify-center p-4 z-40">
          <div className="w-full max-w-2xl bg-[#091220] border-2 border-amber-500/45 rounded-2xl overflow-hidden shadow-2xl">
            <div className="bg-slate-900 px-5 py-3.5 border-b border-slate-800 flex items-center justify-between">
              <div>
                <div className="text-xs font-bold text-amber-400">جناح المجد والبطولات 3D</div>
                <h3 className="text-base font-extrabold text-white">
                  غرفة الجوائز والقمصان — {career.profile.fullName}
                </h3>
              </div>
              <button
                onClick={() => setTrophyInspectorOpen(false)}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold"
              >
                إغلاق
              </button>
            </div>
            <div className="p-5 max-h-[65vh] overflow-y-auto space-y-5">
              <div>
                <div className="text-xs font-bold text-slate-400 mb-2">
                  الكؤوس والجوائز الفردية المعروضة ({career.trophies.length})
                </div>
                {career.trophies.length === 0 ? (
                  <div className="p-4 rounded-xl bg-slate-900/70 border border-slate-800 text-xs text-slate-400 text-center">
                    لا توجد كؤوس بعد — الفوز بالدوري أو الكأس أو الجوائز الفردية سيضيف مجسمات ذهبية هنا تلقائياً!
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {career.trophies.map((t) => (
                      <div
                        key={t.id}
                        className="p-3 rounded-xl bg-[#0d1522] border border-amber-500/35 flex items-center justify-between gap-2"
                      >
                        <div>
                          <div className="text-xs font-extrabold text-amber-300">{t.title}</div>
                          <div className="text-[11px] text-slate-400">{t.clubName}</div>
                        </div>
                        <span className="text-xs font-mono-num text-slate-300">م{t.season}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <div className="text-xs font-bold text-slate-400 mb-2">
                  القمصان المعلّقة في سجل مسيرتك ({representedClubs.length})
                </div>
                <div className="flex flex-wrap gap-2.5">
                  {representedClubs.map((rc) => (
                    <div
                      key={rc.id}
                      className="px-3.5 py-2 rounded-xl bg-[#0d1522] border border-slate-700 flex items-center gap-2"
                    >
                      <span
                        className="w-4 h-5 rounded-sm border border-white/20"
                        style={{ backgroundColor: rc.primaryColor }}
                      />
                      <span className="text-xs font-bold text-white">
                        {rc.name} #{career.contract.jerseyNumber}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Interactive Smart TV Broadcast Modal */}
      {tvOpen && (
        <div className="absolute inset-0 bg-black/75 flex items-center justify-center p-4 z-40">
          <div className="w-full max-w-2xl bg-[#091220] border-2 border-slate-700 rounded-2xl overflow-hidden shadow-2xl">
            <div className="bg-slate-900 px-5 py-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <span className="px-2.5 py-1 rounded bg-emerald-500 text-slate-950 font-bold text-xs">
                  البث المباشر
                </span>
                <span className="font-bold text-white text-sm">استوديو التحليلات الرياضية</span>
              </div>
              <div className="flex items-center gap-1.5">
                {(['news', 'analysis', 'standings'] as const).map((ch) => (
                  <button
                    key={ch}
                    onClick={() => setTvChannel(ch)}
                    className={`px-3 py-1 rounded text-xs font-semibold ${
                      tvChannel === ch ? 'bg-emerald-600 text-white' : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    {ch === 'news' ? 'الأخبار والانتقالات' : ch === 'analysis' ? 'تحليل مستواك' : 'جدول الدوري'}
                  </button>
                ))}
                <button
                  onClick={() => setTvOpen(false)}
                  className="mr-2 px-3 py-1 rounded bg-rose-600/80 hover:bg-rose-500 text-white text-xs font-bold"
                >
                  إغلاق التلفاز
                </button>
              </div>
            </div>

            <div className="p-6 max-h-[65vh] overflow-y-auto space-y-4">
              {tvChannel === 'news' && (
                <div className="space-y-3">
                  <h3 className="text-lg font-bold text-white">نشرة الأخبار الرياضية العاجلة</h3>
                  {career.news.slice(0, 6).map((item) => (
                    <div
                      key={item.id}
                      className="p-3.5 rounded-xl bg-slate-900/90 border border-slate-800 space-y-1"
                    >
                      <div className="text-[11px] text-emerald-400">
                        {item.outlet} · الموسم {item.season} الأسبوع {item.week}
                      </div>
                      <div className="font-bold text-white text-sm">{item.headline}</div>
                      <p className="text-xs text-slate-300">{item.summary}</p>
                    </div>
                  ))}
                </div>
              )}

              {tvChannel === 'analysis' && (
                <div className="space-y-4">
                  <h3 className="text-lg font-bold text-white">
                    استوديو التحليل الفني — {career.profile.fullName}
                  </h3>
                  <div className="grid grid-cols-3 gap-3">
                    <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 text-center">
                      <div className="text-xs text-slate-400">التقييم العام</div>
                      <div className="text-2xl font-bold font-mono-num text-emerald-400">
                        {career.ovr}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 text-center">
                      <div className="text-xs text-slate-400">متوسط التقييم</div>
                      <div className="text-2xl font-bold font-mono-num text-amber-400">
                        {career.avgRating.toFixed(1)}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 text-center">
                      <div className="text-xs text-slate-400">مساهمات الأهداف</div>
                      <div className="text-2xl font-bold font-mono-num text-white">
                        {career.totalGoals + career.totalAssists}
                      </div>
                    </div>
                  </div>
                  <p className="text-sm text-slate-300 leading-relaxed">
                    يرى محللو القناة أن {career.profile.fullName} يمر بفترة تطور واضحة مع {club.name}.
                    {career.nationalTeamCalledUp
                      ? ` كما أصبح عنصراً أساسياً في قائمة منتخب ${career.profile.nationality}.`
                      : ` ومع استمرار هذا الأداء قد ينال فرصة استدعاء قريبة للمنتخب الوطني.`}
                  </p>
                </div>
              )}

              {tvChannel === 'standings' && (
                <div>
                  <h3 className="text-base font-bold text-white mb-3">ترتيب {club.leagueName}</h3>
                  <table className="w-full text-xs text-right">
                    <thead>
                      <tr className="text-slate-400 border-b border-slate-800">
                        <th className="py-2">#</th>
                        <th className="py-2">النادي</th>
                        <th className="py-2">لعب</th>
                        <th className="py-2">فاز</th>
                        <th className="py-2">له/عليه</th>
                        <th className="py-2">نقاط</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sortedTable.map((row, idx) => (
                        <tr
                          key={row.clubId}
                          className={`border-b border-slate-800/60 ${
                            row.clubId === club.id
                              ? 'bg-emerald-950/40 text-emerald-300 font-bold'
                              : 'text-slate-200'
                          }`}
                        >
                          <td className="py-2 font-mono-num">{idx + 1}</td>
                          <td className="py-2">{row.clubName}</td>
                          <td className="py-2 font-mono-num">{row.played}</td>
                          <td className="py-2 font-mono-num">{row.won}</td>
                          <td className="py-2 font-mono-num">
                            {row.gf}:{row.ga}
                          </td>
                          <td className="py-2 font-mono-num font-bold">{row.points}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
