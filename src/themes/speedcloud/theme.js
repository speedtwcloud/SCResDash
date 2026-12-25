(function register() {
  "use strict";
  const base = new URL(".", document.currentScript.src);
  const bundledBrand = new Set(["speedcloud-avatar.svg","speedcloud-favicon.svg","speedcloud-logo.svg","speedcloud-mark.svg","speedcloud-header-light.svg","speedcloud-header-dark.svg","speedcloud-stacked-light.svg","speedcloud-stacked-dark.svg"]);
  const messages = {
    "en-US": {
      "community.yourSpace": "MY CLUB DAYS",
      "community.adminSpace": "COMMUNITY ADMIN",
      "community.sidebarLabel": "A little cloud. All the things we love.",
      "community.join": "Meet us on Discord",
      "community.footer": "Collect the moments you love",
      "community.panelTitle": "Your people are here.",
      "community.panelCopy": "Show off a creation, start a game, or chat about your latest obsession. Pull up a chair and bring an idea.",
      "login.navigation": "Website navigation",
      "login.communityLabel": "FREE HOSTING × SHARED PASSIONS",
      "login.heroLineOne": "Things we love.",
      "login.heroLineTwo": "A cloud to share.",
      "login.heroCopy": "For games, creations, and ideas that won’t sit still. Bring your friends and make a little everyday magic together.",
      "login.cloudChip": "A little idea is growing ✧",
      "login.friendsChip": "Find your kind of people",
      "login.welcomeLabel": "YOUR CLOUD CLUB ENTRANCE",
      "login.welcomeTitle": "Let’s hang out again.",
      "login.subtitle": "Sign in with Discord and step into your cloud clubhouse.",
      "login.communityHint": "New around here? Come say hello.",
      "login.stat.panel": "Create and manage your own servers",
      "login.stat.coins": "Grow your space with community coins",
      "login.stat.oauth": "Easy sign-in with your Discord account",
      "login.footerNote": "It all starts with a little idea.",
      "dashboard.welcome": "Welcome back, {name}!",
      "dashboard.welcomeCopy": "Save yesterday’s inspiration. Start today’s little adventure. Your worlds are right here.",
      "dashboard.resources": "Adventure supplies",
      "dashboard.expandResources": "Get more resources",
      "dashboard.serversHint": "Every little world has a story.",
      "dashboard.emptyTitle": "Your first world is waiting.",
      "dashboard.noServers": "Start with a server and give your idea a home.",
      "dashboard.firstServer": "Create your first server",
      "dashboard.retry": "Try again",
      "feedback.errorTitle": "Hit some turbulence. This page can't open yet.",
      "feedback.offlineTitle": "The little cloud lost its signal.",
      "dashboard.accountName": "Discord ID",
      "create.identityTitle": "Give your world a name",
      "create.identityHint": "Choose a name that makes your server easy to find.",
      "create.environmentTitle": "Find it a home",
      "create.environmentHint": "Pick what you want to run and a node to host it on.",
      "create.resourcesTitle": "Pack the essentials",
      "create.resourcesHint": "Assign your available resources, then check the summary before you go.",
      "create.title": "Create a server",
      "create.submit": "Create server",
      "nav.create": "Create a server",
      "nav.dashboard": "My little corner",
      "upgrade.buy": "Expand resources",
      "upgrade.buyResources": "Expand with coins",
      "upgrade.confirmBuy": "Use coins",
      "redeem.kicker": "A LITTLE COMMUNITY SURPRISE",
      "redeem.featureTitle": "Got a little something?",
      "redeem.featureCopy": "Drop your code here to claim coins or resources for your next idea.",
      "shell.skipContent": "Skip to main content",
      "shell.darkTheme": "Switch to dark mode",
      "shell.lightTheme": "Switch to light mode",
      "dashboard.servers": "My project board",
      "dashboard.account": "My club profile",
      "club.memberPass": "MEMBER PASS / CLOUD CLUB",
      "club.posterNote": "Our story starts with “what if we tried?”",
      "club.posterBrand": "{name} / CLOUD CLUB",
      "club.sceneWordOne": "CLOUD",
      "club.sceneWordTwo": "CLUB.",
      "club.sidebarStamp": "CLOUD CLUB",
      "club.welcomeSticker": "HELLO!",
      "club.about": "What you can do at {name}",
      "club.noteOne": "A place for the worlds you love",
      "club.noteOneCopy": "Game servers, bots, and personal creations.",
      "club.noteTwo": "Find people on your wavelength",
      "club.noteTwoCopy": "Trade ideas, or simply hang out together.",
      "club.noteThree": "Give small ideas room to grow",
      "club.noteThreeCopy": "Start free. Add resources with coins.",
      "club.dashboardNote": "A new day at the cloud club.",
      "club.notice": "CLUB NOTICE / SAY HELLO",
      "club.resourceNote": "Pack your supplies for the next little world.",
      "orbit.toggle": "Open or close cloud navigation",
      "orbit.caption": "CLOUD MENU",
      "orbit.previous": "Previous function",
      "orbit.next": "Next function",
      "orbit.hint": "Scroll to choose · click to open",
      "orbit.account": "Open user menu"
    },
    "zh-TW": {
      "community.yourSpace": "我的社團日常",
      "community.adminSpace": "社群管理",
      "community.sidebarLabel": "小小雲端，大大的喜歡。",
      "community.join": "到 Discord 找大家",
      "community.footer": "收藏每一個喜歡的瞬間",
      "community.panelTitle": "同好集合，缺你一位。",
      "community.panelCopy": "分享新作品、揪團開服，或單純聊聊今天的喜歡。帶著你的點子來坐坐吧。",
      "login.navigation": "網站導覽",
      "login.communityLabel": "免費託管 × 同好集合",
      "login.heroLineOne": "喜歡的事，",
      "login.heroLineTwo": "一起放上雲端。",
      "login.heroCopy": "給遊戲、創作，還有腦中停不下來的小點子。帶上你的夥伴，在這裡開啟屬於你們的日常。",
      "login.cloudChip": "靈感正在發芽 ✧",
      "login.friendsChip": "這裡有你的同好",
      "login.welcomeLabel": "你的雲端社團入口",
      "login.welcomeTitle": "今天，也一起玩吧。",
      "login.subtitle": "用 Discord 登入，推開你的雲端社團大門。",
      "login.communityHint": "第一次來？先到社群打聲招呼吧。",
      "login.stat.panel": "建立、管理自己的伺服器",
      "login.stat.coins": "用社群代幣擴充資源",
      "login.stat.oauth": "使用 Discord 帳號輕鬆登入",
      "login.footerNote": "從一個小點子，開始。",
      "dashboard.welcome": "歡迎回來，{name}！",
      "dashboard.welcomeCopy": "存檔昨天的靈感，開啟今天的小冒險。你的雲端小世界，一直都在。",
      "dashboard.resources": "冒險補給站",
      "dashboard.expandResources": "擴充資源",
      "dashboard.serversHint": "每個小世界，都有自己的故事。",
      "dashboard.emptyTitle": "第一個小世界，等你開場。",
      "dashboard.noServers": "從一台伺服器開始，讓你的點子有個家。",
      "dashboard.firstServer": "建立第一台伺服器",
      "dashboard.retry": "再試一次",
      "feedback.errorTitle": "遇到一點亂流，這頁暫時打不開。",
      "feedback.offlineTitle": "小雲朵暫時收不到訊號。",
      "dashboard.accountName": "Discord ID",
      "create.identityTitle": "替小世界取個名字",
      "create.identityHint": "用一個好認的名字，找到你的伺服器。",
      "create.environmentTitle": "選擇它的家",
      "create.environmentHint": "挑選要執行的類型，以及安放伺服器的節點。",
      "create.resourcesTitle": "準備需要的資源",
      "create.resourcesHint": "依你的可用額度分配，確認下方摘要後就能出發。",
      "create.title": "建立伺服器",
      "create.submit": "建立伺服器",
      "nav.create": "建立伺服器",
      "nav.dashboard": "我的小天地",
      "upgrade.buy": "確認擴充",
      "upgrade.buyResources": "用代幣擴充",
      "upgrade.confirmBuy": "確認使用代幣",
      "redeem.kicker": "社群的小驚喜",
      "redeem.featureTitle": "收到一份禮物了嗎？",
      "redeem.featureCopy": "把你的兌換碼貼在這裡，領取代幣或資源，繼續你的下一個點子。",
      "shell.skipContent": "跳至主要內容",
      "shell.darkTheme": "切換為深色",
      "shell.lightTheme": "切換為淺色",
      "dashboard.servers": "我的作品看板",
      "dashboard.account": "我的社團名片",
      "club.memberPass": "MEMBER PASS / 社團入場券",
      "club.posterNote": "從一個「好想試試看」，開始我們的故事。",
      "club.posterBrand": "{name} / 雲端社團",
      "club.sceneWordOne": "雲端",
      "club.sceneWordTwo": "社團。",
      "club.sidebarStamp": "雲端社團",
      "club.welcomeSticker": "嗨！",
      "club.about": "在 {name} 可以做什麼",
      "club.noteOne": "為喜歡的世界，留一個位置",
      "club.noteOneCopy": "遊戲伺服器、機器人與你的創作。",
      "club.noteTwo": "和頻率相同的人，相遇",
      "club.noteTwoCopy": "分享靈感，或只是一起放空。",
      "club.noteThree": "讓小小的點子，慢慢長大",
      "club.noteThreeCopy": "免費開始，用代幣補充更多資源。",
      "club.dashboardNote": "今天的社團日常，開始！",
      "club.notice": "CLUB NOTICE / 社團留言板",
      "club.resourceNote": "整理好行囊，再去創造新的小世界。",
      "orbit.toggle": "展開或收合雲朵選單",
      "orbit.caption": "雲朵選單",
      "orbit.previous": "上一個功能",
      "orbit.next": "下一個功能",
      "orbit.hint": "滾輪切換・點選前往",
      "orbit.account": "開啟使用者選單"
    }
  };
  // The base every other theme builds on; see public/assets/app/extend-theme.js.
  window.SCResDashBaseTheme = function createTheme(ui) {
    const { root, state, t, icon, escapeHtml, brandImage, brandLockup, communityLink, navItems, avatar, greeting, number, resourceStrip, resourceDefinitions, resourceCard, dashboardServerLoading, formatShortDate, pageHead, logList, navigate, syncShellState } = ui;

    const communityMotion = new Map();
    const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const pointerPreference = window.matchMedia('(hover: hover) and (pointer: fine)');
    const mobileNavigation = window.matchMedia('(max-width: 980px)');

    function cleanupCommunityMotion(scope = root) {
      for (const [node, cleanup] of communityMotion) {
        if (node === scope || scope.contains(node) || !node.isConnected) {
          cleanup();
          communityMotion.delete(node);
        }
      }
    }

    function initCommunityMotion(scope = root) {
      cleanupCommunityMotion(scope);
      if (motionPreference.matches || document.hidden) return;
      const cards = [...scope.querySelectorAll('.dashboard-welcome, .metric-card, .main > .panel, .main > .page-head, .dashboard-layout > *, .admin-metric, .admin-option, .mobile-server-card, .login-showcase, .community-login-card')];
      const reveal = (node, index) => {
        node.style.setProperty('--reveal-delay', `${Math.min(index, 5) * 55}ms`);
        node.classList.add('reveal-in');
      };
      if ('IntersectionObserver' in window && cards.length) {
        const observer = new IntersectionObserver((entries) => {
          entries.filter((entry) => entry.isIntersecting).forEach((entry, index) => {
            reveal(entry.target, index);
            observer.unobserve(entry.target);
          });
        }, { threshold: 0.08 });
        cards.forEach((node) => observer.observe(node));
        communityMotion.set(scope, () => observer.disconnect());
      } else cards.forEach(reveal);

      if (!pointerPreference.matches) return;
      scope.querySelectorAll('[data-cloud-scene]').forEach((scene) => {
        let frame = 0;
        let x = 0;
        let y = 0;
        const move = (event) => {
          const rect = scene.getBoundingClientRect();
          x = ((event.clientX - rect.left) / rect.width - 0.5) * 18;
          y = ((event.clientY - rect.top) / rect.height - 0.5) * 14;
          if (!frame) frame = requestAnimationFrame(() => {
            scene.style.setProperty('--pointer-x', `${x}px`);
            scene.style.setProperty('--pointer-y', `${y}px`);
            frame = 0;
          });
        };
        const reset = () => {
          cancelAnimationFrame(frame);
          frame = 0;
          scene.style.setProperty('--pointer-x', '0px');
          scene.style.setProperty('--pointer-y', '0px');
        };
        scene.addEventListener('pointermove', move);
        scene.addEventListener('pointerleave', reset);
        communityMotion.set(scene, () => {
          reset();
          scene.removeEventListener('pointermove', move);
          scene.removeEventListener('pointerleave', reset);
        });
      });
    }



    let routeFlight = null;
    function cancelRouteFlight() {
      const flight = routeFlight;
      if (!flight) return;
      routeFlight = null;
      cancelAnimationFrame(flight.clothFrame);
      cancelAnimationFrame(flight.ropeFrame);
      flight.animations.forEach(animation => animation.cancel());
      flight.layer.remove();
      document.body.classList.remove('cloud-route-moving');
      root.querySelector('.main')?.removeAttribute('aria-busy');
    }

    async function navigateWithCloud(path) {
      cancelRouteFlight();
      const main = root.querySelector('.app-content .main');
      if (!main || location.pathname === path || motionPreference.matches || document.hidden) return navigate(path);
      const bounds = main.getBoundingClientRect();
      const logo = root.querySelector('.orbit-trigger');
      const logoBounds = logo?.getBoundingClientRect();
      const y = Math.max(85, Math.min(innerHeight - 150, (logoBounds?.top || innerHeight * .42) - 22));
      const layer = document.createElement('div');
      layer.className = 'cloud-route-layer';
      layer.setAttribute('aria-hidden', 'true');
      layer.inert = true;
      const sheet = document.createElement('div');
      sheet.className = 'cloud-tow-sheet';
      sheet.style.background = getComputedStyle(document.body).background;
      const snapshot = main.cloneNode(true);
      snapshot.removeAttribute('id');
      snapshot.querySelectorAll('[id]').forEach(node => node.removeAttribute('id'));
      snapshot.querySelectorAll('.reveal-in').forEach(node => node.classList.remove('reveal-in'));
      Object.assign(snapshot.style, { position: 'absolute', left: `${bounds.left}px`, top: `${bounds.top}px`, width: `${bounds.width}px`, maxWidth: 'none', margin: '0', transform: 'none', opacity: '1' });
      const snapshotHost = document.createElement('div');
      snapshotHost.className = 'app-content';
      snapshotHost.style.marginLeft = '0';
      snapshotHost.append(snapshot);
      sheet.append(snapshotHost);
      const flyer = document.createElement('div');
      flyer.className = 'cloud-tow-flyer';
      flyer.style.top = `${y}px`;
      flyer.innerHTML = `<svg class="cloud-tow-rope" viewBox="0 0 300 100" preserveAspectRatio="none"><path class="rope-shadow" d="M0 57 Q140 88 296 47"/><path d="M0 57 Q140 88 296 47"/><circle cx="5" cy="58" r="5"/></svg><span class="cloud-tow-wind" aria-hidden="true"></span>${brandImage('', 'mascot', 'page', 'cloud-tow-mascot')}<span class="cloud-tow-star">✦</span>`;
      const sourceImage = logo?.querySelector('img');
      const sourceBounds = sourceImage?.getBoundingClientRect() || logoBounds;
      const flyerWidth = innerWidth <= 640 ? 145 : 185;
      const flyerHeight = innerWidth <= 640 ? 125 : 150;
      const sourceScale = (sourceBounds?.width || 54) / flyerHeight;
      const sourceX = (sourceBounds?.left || 24) + (sourceBounds?.width || 54) / 2 - flyerWidth / 2;
      const sourceY = (sourceBounds?.top || y) + (sourceBounds?.height || 54) / 2 - y - flyerHeight / 2;
      const launchTransform = `translate(${sourceX}px, ${sourceY}px) scale(${sourceScale})`;
      flyer.style.transform = launchTransform;
      const launchIcon = sourceImage?.cloneNode(true);
      if (launchIcon) {
        launchIcon.removeAttribute('id');
        launchIcon.className = 'cloud-tow-launch-icon';
        Object.assign(launchIcon.style, { position: 'absolute', left: `${(flyerWidth - flyerHeight) / 2}px`, width: `${flyerHeight}px`, height: `${flyerHeight}px`, objectFit: 'cover', borderRadius: '50%', overflow: 'hidden' });
        flyer.append(launchIcon);
      }
      const flightDetails = [...flyer.querySelectorAll('.cloud-tow-mascot, .cloud-tow-wind, .cloud-tow-star')];
      // The mascot is square artwork contained in the flyer. Pin to its visible tail,
      // not the rotated bounding box or the transparent edge of the image.
      const ropePin = document.createElement('span');
      ropePin.className = 'cloud-tow-pin';
      Object.assign(ropePin.style, { position: 'absolute', left: `${(flyerWidth - flyerHeight) / 2 + flyerHeight * .15}px`, top: `${flyerHeight * .64}px`, width: '0', height: '0' });
      flyer.append(ropePin);
      const rope = flyer.querySelector('.cloud-tow-rope');
      rope.classList.add('cloud-tow-rope-live');
      rope.removeAttribute('viewBox');
      rope.removeAttribute('preserveAspectRatio');
      rope.setAttribute('viewBox', '-10 -200 600 400');
      Object.assign(rope.style, { left: '-10px', top: '-200px', width: '600px', height: '400px' });
      flightDetails.forEach(element => { element.style.opacity = '0'; });
      layer.append(sheet, rope, flyer);
      const flight = { layer, animations: [], clothFrame: 0 };
      routeFlight = flight;
      document.body.append(layer);
      const anchorY = y + (innerWidth <= 640 ? 71 : 85);
      const ropePaths = rope.querySelectorAll('path');
      const ropeKnot = rope.querySelector('circle');
      const drawRope = () => {
        if (routeFlight !== flight) return;
        const pageBounds = sheet.getBoundingClientRect();
        const pinBounds = ropePin.getBoundingClientRect();
        const ax = pageBounds.left + 5;
        const ay = pageBounds.top + anchorY;
        const bx = pinBounds.left;
        const by = pinBounds.top;
        const span = Math.hypot(bx - ax, by - ay);
        const slack = Math.max(3, Math.min(30, 45 - span * .12));
        // Fixed small SVG surface: only transform/path changes, never per-frame layout sizing.
        rope.style.transform = `translate(${ax}px, ${ay}px)`;
        const dx = bx - ax;
        const dy = by - ay;
        const curve = `M 0 0 Q ${dx / 2} ${dy / 2 + slack} ${dx} ${dy}`;
        ropePaths.forEach(path => path.setAttribute('d', curve));
        ropeKnot.setAttribute('cx', '0');
        ropeKnot.setAttribute('cy', '0');
        flight.ropeFrame = requestAnimationFrame(drawRope);
      };
      drawRope();
      document.body.classList.add('cloud-route-moving');
      main.setAttribute('aria-busy', 'true');
      try {
        const width = innerWidth;
        const ropeLead = width <= 640 ? 135 : 209;
        const pullPose = `translate(${ropeLead}px, -18px) scale(1)`;
        let pageReady = false;
        const loading = navigate(path).then(() => { pageReady = true; });
        const takeoff = flyer.animate([
          { transform: launchTransform },
          { transform: `translate(${sourceX}px, ${sourceY}px) scale(${Math.min(1, sourceScale * 1.65)})`, offset: .3 },
          { transform: pullPose },
        ], { duration: 300, easing: 'cubic-bezier(.3,.1,.7,.8)', fill: 'both' });
        flight.animations.push(takeoff);
        if (launchIcon) flight.animations.push(launchIcon.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 240, fill: 'both' }));
        flightDetails.forEach(element => flight.animations.push(element.animate([
          { opacity: 0 }, { opacity: element.classList.contains('cloud-tow-wind') ? .35 : 1 },
        ], { duration: 220, delay: 60, fill: 'both' })));
        await takeoff.finished.catch(() => {});
        if (routeFlight !== flight) return;
        // Each tug is a complete A → B → A cycle; release only from A.
        const waitedForPage = !pageReady;
        if (waitedForPage) {
          const tugDuration = 420;
          const tugDistance = width < 700 ? 42 : 68;
          const tug = flyer.animate([
            { transform: pullPose, easing: 'ease-in-out' },
            { transform: `translate(${ropeLead + tugDistance}px, -23px) rotate(-5deg) scale(1.04, .96)`, offset: .5, easing: 'ease-in-out' },
            { transform: pullPose },
          ], { duration: tugDuration, iterations: Infinity, fill: 'both' });
          flight.animations.push(tug);
          await loading;
          if (routeFlight !== flight) return;
          const elapsedTug = Number(tug.currentTime || 0);
          if (elapsedTug > 0) {
            tug.effect.updateTiming({ iterations: Math.ceil(elapsedTug / tugDuration) });
            await tug.finished.catch(() => {});
            if (routeFlight !== flight) return;
          }
        }
        const releasePose = pullPose;
        flight.animations.forEach(animation => animation.cancel());
        flight.animations = [];
        flyer.style.transform = releasePose;
        if (launchIcon) launchIcon.style.opacity = '0';
        flightDetails.forEach(element => { element.style.opacity = element.classList.contains('cloud-tow-wind') ? '.35' : '1'; });
        const destination = root.querySelector('.app-content .main');
        if (!destination || location.pathname !== path) return;
        destination.setAttribute('aria-busy', 'true');
        window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
        const duration = width < 700 ? 600 : 750;
        const timing = { duration, easing: waitedForPage ? 'cubic-bezier(.45,0,.55,1)' : 'cubic-bezier(.2,.1,.5,1)', fill: 'both' };
        flight.animations.push(
          sheet.animate([
            { transform: 'translateX(0)', offset: 0 },
            { transform: `translateX(${width * 1.12}px)`, offset: 1 },
          ], timing),
          flyer.animate([
            { transform: releasePose, offset: 0 },
            { transform: `translateX(${width * 1.12 + ropeLead}px) translateY(-34px) rotate(-2deg)`, offset: 1 },
          ], timing),
          destination.animate([
            { transform: 'translateX(-42px)', opacity: .75 },
            { transform: 'translateX(0)', opacity: 1 },
          ], { duration: duration * .82, delay: duration * .18, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'both' }),
        );
        // Precomputed silhouette keyframes avoid per-pixel turbulence/displacement repainting.
        const edgeFrames = Array.from({ length: 9 }, (_, frame) => {
          const progress = frame / 8;
          const amplitude = Math.sin(progress * Math.PI) * (width < 700 ? 12 : 22);
          const edge = Array.from({ length: 13 }, (_, i) => {
            const position = i / 12;
            const pinDistance = Math.min(1, Math.abs(position * innerHeight - anchorY) / 130);
            return `${Math.max(0, amplitude * (1 + Math.sin(position * Math.PI * 4 - progress * Math.PI * 3)) * pinDistance)}px ${position * 100}%`;
          });
          return { offset: progress, clipPath: `polygon(${edge.join(',')},100% 100%,100% 0%)` };
        });
        sheet.style.clipPath = edgeFrames[3].clipPath;
        flight.animations.push(snapshotHost.animate([
          { transform: 'translateY(0) skewY(0deg)' },
          { transform: 'translateY(-10px) skewY(-.7deg)', offset: .3 },
          { transform: 'translateY(6px) skewY(.5deg)', offset: .6 },
          { transform: 'translateY(-4px) skewY(-.3deg)' },
        ], { duration, easing: 'ease-in-out', fill: 'both' }));
        await Promise.allSettled(flight.animations.map(animation => animation.finished));
        if (routeFlight === flight) {
          destination.removeAttribute('aria-busy');
          destination.querySelector('h1')?.setAttribute('tabindex', '-1');
          destination.querySelector('h1')?.focus({ preventScroll: true });
        }
      } finally {
        if (routeFlight === flight) cancelRouteFlight();
      }
    }



    function configuredLink(url) {
      return typeof url === 'string' && Boolean(url.trim()) && url.trim() !== '#';
    }

    // A page that is loading keeps the height of the page before it, so the credit does not jump up and back down.
    let pageHeight = 0;
    function rememberPageHeight(scope) {
      if (scope?.matches?.('.main')) pageHeight = scope.offsetHeight;
    }
    function holdPageHeight(scope) {
      if (!scope?.matches?.('.main')) return;
      const loading = scope.querySelector(':scope > [aria-busy="true"], .plugin-catalog > .loading-state');
      scope.style.minHeight = loading ? `${pageHeight}px` : '';
    }

    function renderLogin() {
      const config = state.bootstrap.config;
      const links = config.links;
      const textLink = key => `<a href="${escapeHtml(links[key])}">${t('login.' + key)}</a>`;
      const policies = ['terms', 'privacy'].filter(key => configuredLink(links[key])).map(textLink);
      const community = communityLink('community-text-link');
      const siteName = config.name || 'SCResDash';
      return `
        <div class="login-page community-login">
          <header class="login-nav">
            <a class="brand community-brand" href="/auth/login" aria-label="${escapeHtml(config.name)}">
              ${brandLockup(config.banner, 'page', 'brand-lockup', config)}
            </a>
            <nav class="login-links" aria-label="${t('login.navigation')}">
              ${['official', 'panel', 'docs'].filter(key => configuredLink(links[key])).map(textLink).join('')}
              <button class="icon-button" type="button" data-theme-toggle aria-label="${t('shell.theme')}">${icon(state.theme === 'dark' ? 'sun' : 'moon')}</button>
            </nav>
          </header>
          <main class="login-main community-login-main">
            <section class="login-showcase">
              <div class="club-poster-meta"><span>${t('club.posterBrand', { name: escapeHtml(siteName.toUpperCase()) })}</span><span aria-hidden="true">✦ · ✧</span></div>
              <span class="community-kicker"><span class="kicker-dot"></span>${t('login.communityLabel')}</span>
              <h1 class="login-hero-title">${t('login.heroLineOne')}<br /><span>${t('login.heroLineTwo')}</span></h1>
              <p class="login-hero-copy">${t('login.heroCopy')}</p>
              <div class="cloud-scene" data-cloud-scene aria-hidden="true">
                <svg class="club-word-filter"><filter id="club-word-outline" color-interpolation-filters="sRGB"><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  1 0 0 1 -1" result="outline" /><feFlood /><feComposite in2="outline" operator="in" /></filter></svg>
                <span class="club-scene-word">${t('club.sceneWordOne')}<br />${t('club.sceneWordTwo')}</span>
                <div class="club-scene-sun"></div><div class="club-scene-ring"></div>
                <div class="cloud-scene-halo"></div>
                <div class="cloud-scene-orbit"></div>
                ${brandImage('', 'mascot', 'page', 'cloud-scene-mascot')}
                <span class="cloud-scene-star star-one">✦</span><span class="cloud-scene-star star-two">✧</span><span class="cloud-scene-star star-three">✦</span>
                <span class="cloud-scene-chip chip-one">${icon('server')}${t('login.cloudChip')}</span>
                <span class="cloud-scene-chip chip-two">${icon('discord')}${t('login.friendsChip')}</span>
              </div>
              <div class="club-poster-bottom"><span>${t('club.posterNote')}</span><span aria-hidden="true">↗</span></div>
            </section>
            <section class="login-card community-login-card" aria-labelledby="login-heading">
              <div class="club-ticket-label"><span>${t('club.memberPass')}</span><span aria-hidden="true">✳</span></div>
              ${brandImage(config.ico, 'icon', 'panel', 'login-avatar')}
              <div class="login-card-heading"><span class="community-kicker">${t('login.welcomeLabel')}</span><h2 id="login-heading">${t('login.welcomeTitle')}</h2><p>${t('login.subtitle')}</p></div>
              <div class="login-card-actions">
                <a class="button primary discord-login" href="/auth/discord">${icon('discord')}${t('login.discord')}${icon('arrowRight')}</a>
              </div>
              <ul class="login-benefits"><li>${icon('check')}${t('login.stat.panel')}</li><li>${icon('check')}${t('login.stat.coins')}</li><li>${icon('check')}${t('login.stat.oauth')}</li></ul>
              ${community ? `<div class="login-card-footer"><p>${t('login.communityHint')}</p>${community}</div>` : ''}
              ${policies.length ? `<p class="terms-line">${t('login.agree.prefix')} ${policies.join(' ' + t('login.agree.middle') + ' ')}</p>` : ''}
            </section>
          </main>
          <section class="club-login-notes" aria-label="${t('club.about', { name: escapeHtml(siteName) })}">
            <div><span class="club-note-number" aria-hidden="true">01</span><div><strong>${t('club.noteOne')}</strong><p>${t('club.noteOneCopy')}</p></div>${icon('server')}</div>
            <div><span class="club-note-number" aria-hidden="true">02</span><div><strong>${t('club.noteTwo')}</strong><p>${t('club.noteTwoCopy')}</p></div>${icon('discord')}</div>
            <div><span class="club-note-number" aria-hidden="true">03</span><div><strong>${t('club.noteThree')}</strong><p>${t('club.noteThreeCopy')}</p></div>${icon('gift')}</div>
          </section>
          <footer class="login-footer"><span>${escapeHtml(siteName)} · ${t('community.footer')}</span><span>${t('login.footerNote')}</span></footer>
          <footer data-project-credit></footer>
          <div class="toast-host" id="toast-host"></div>
        </div>
      `;
    }

    function userDock(user) {
      const activeLanguage = state.bootstrap.languages.find((lang) => lang.code === state.lang) || state.bootstrap.languages[0];
      const languages = state.bootstrap.languages
        .map(
          (lang) => `
            <button class="${lang.code === state.lang ? 'active' : ''}" type="button" data-language-option="${escapeHtml(lang.code)}">
              <span>${escapeHtml(lang.name)}</span>
              <small>${escapeHtml(lang.code)}</small>
            </button>
          `
        )
        .join('');
      return `
        <div class="sidebar-user-area orbit-user ${state.userDockOpen ? 'expanded' : ''}">
          <section class="user-dock ${state.userDockOpen ? 'expanded' : ''}">
            <button class="user-main" type="button" data-user-toggle="true" aria-label="${t('orbit.account')}: ${escapeHtml(user.discord_name)}" aria-controls="orbit-user-actions" aria-expanded="${state.userDockOpen ? 'true' : 'false'}">
              ${avatar(user)}
              <span class="user-copy">
                <span class="user-greeting">${escapeHtml(greeting())}</span>
                <strong class="user-name">${escapeHtml(user.discord_name)}</strong>
                <span class="user-meta">${icon('coin')} ${number(user.coin)}</span>
              </span>
              <span class="dock-chevron">${icon('chevron')}</span>
            </button>
            <div id="orbit-user-actions" class="dock-actions" ${state.userDockOpen ? '' : 'inert'}>
              <button type="button" data-theme-toggle="true">${icon(state.theme === 'dark' ? 'sun' : 'moon')}<span>${state.theme === 'dark' ? t('shell.lightTheme') : t('shell.darkTheme')}</span></button>
              <div class="language-control ${state.languageMenuOpen ? 'open' : ''}">
                <span class="language-label">${t('shell.language')}</span>
                <button class="language-trigger" type="button" data-language-menu="true" aria-expanded="${state.languageMenuOpen ? 'true' : 'false'}">
                  ${icon('globe')}<span>${escapeHtml(activeLanguage?.name || state.lang)}</span>
                </button>
                <div class="language-popover" ${state.languageMenuOpen ? '' : 'inert'}>
                  ${languages}
                </div>
              </div>
              <button class="danger" type="button" data-logout>${icon('external')}<span>${t('shell.logout')}</span></button>
            </div>
          </section>
        </div>
      `;
    }

    function sidebar(user) {
      const config = state.bootstrap.config;
      const isAdmin = user?.admin === true || Number(user?.admin) === 1;
      const nav = navItems
        .map((item, index) => {
          const active = location.pathname === item.path ? 'active' : '';
          return `
            <button class="nav-button ${active}" type="button" data-nav="${item.path}" style="--delay:${index * 45}ms">
              ${icon(item.icon)}
              <span>${t(item.labelKey)}</span>
            </button>
          `;
        })
        .join('');
      return `
        <aside id="community-sidebar" class="sidebar orbit-menu ${state.sidebarOpen ? 'open' : ''}" tabindex="-1" aria-label="${t('shell.menu')}">
          <div class="orbit-fan" aria-hidden="true"></div>
          <button type="button" class="orbit-trigger" data-sidebar-toggle aria-controls="orbit-options" aria-expanded="${state.sidebarOpen}" aria-label="${t('orbit.toggle')}">${brandImage(config.ico, 'icon', 'sidebar', 'orbit-logo', config.name)}<span class="orbit-spark" aria-hidden="true">✦</span></button>
          <span class="orbit-caption">${t('orbit.caption')}</span>
          <section class="sidebar-brand-card">
            <a class="sidebar-brand" href="/dashboard" data-nav="/dashboard" aria-label="${escapeHtml(config.name)}">
              ${brandLockup(config.sidebar_banner, 'sidebar', 'sidebar-brand-image', config)}
            </a>
            <button type="button" class="sidebar-close-button icon-button" data-sidebar-close aria-label="${t('shell.closeMenu')}">${icon('close')}</button>
            <span class="sidebar-community-label">${t('community.sidebarLabel')}</span>
            <span class="club-sidebar-stamp" aria-hidden="true">✧ ${t('club.sidebarStamp')} ✧</span>
          </section>
          <nav id="orbit-options" class="sidebar-nav" aria-label="${t('shell.menu')}">
            <span class="nav-section-label">${t('community.yourSpace')}</span>
            ${nav}
            ${configuredLink(config.links.panel) ? `<a class="nav-button nav-link" href="${escapeHtml(config.links.panel)}" target="_blank" rel="noreferrer">
              ${icon('external')}
              <span>${t('nav.panel')}</span>
            </a>` : ''}
            ${
              isAdmin
                ? `
                  <div class="sidebar-divider"></div>
                  <button class="nav-button admin ${location.pathname.startsWith('/admin') ? 'active' : ''}" type="button" data-nav="/admin">
                    ${icon('settings')}
                    <span>${t('nav.admin')}</span>
                  </button>
                `
                : ''
            }
          </nav>
          <span class="sr-only" data-orbit-announcement aria-live="polite"></span>
        </aside>
      `;
    }

    function shell(content, showResources) {
      const user = state.bootstrap.user;
      const config = state.bootstrap.config;
      return `
        <div class="app-shell">
          <a class="skip-link" href="#main-content">${t('shell.skipContent')}</a>
          ${sidebar(user)}
          ${userDock(user)}
          <button class="sidebar-scrim ${state.sidebarOpen ? 'show' : ''}" type="button" tabindex="-1" data-sidebar-close="true" aria-label="${t('shell.closeMenu')}"></button>
          <div class="app-content">
            <header class="mobile-topbar">
              <button type="button" class="icon-button orbit-mobile-trigger" data-sidebar-toggle="true" aria-label="${t('orbit.toggle')}" aria-controls="community-sidebar" aria-expanded="${state.sidebarOpen}">${brandImage(config.ico, 'icon', 'page', 'orbit-mobile-logo')}<span>${t('shell.menu')}</span></button>
              <a class="mobile-brand" href="/dashboard" data-nav="/dashboard" aria-label="${escapeHtml(config.name)}">
                ${brandLockup(config.sidebar_banner, 'panel', 'mobile-brand-lockup', config)}
              </a>
            </header>
            <main id="main-content" class="main" tabindex="-1">
              ${showResources ? resourceStrip() : ''}
              ${content}
            </main>
          </div>
        </div>
        <div class="toast-host" id="toast-host"></div>
      `;
    }



    function renderDashboard(resources, extra) {
      const { user, config } = state.bootstrap;
      const community = communityLink('button ghost');
      return `
        <section class="dashboard-page">
          <div class="club-page-masthead"><a class="dashboard-brand" href="/dashboard" data-nav="/dashboard" aria-label="${escapeHtml(config.name)}">${brandLockup(config.sidebar_banner, 'page', 'dashboard-brand-lockup', config)}</a><span>${t('club.dashboardNote')}</span></div>
          <div class="club-dashboard-intro">
          <header class="dashboard-welcome">
            <div><span class="community-kicker">${t('community.yourSpace')}</span><h1>${t('dashboard.welcome', { name: escapeHtml(user.discord_name) })}</h1><p>${t('dashboard.welcomeCopy')}</p><div class="welcome-actions"><button type="button" class="primary" data-nav="/servers/create">${icon('plus')}${t('dashboard.addServer')}</button><button type="button" class="ghost" data-nav="/redeem">${icon('gift')}${t('nav.redeem')}</button></div></div>
            ${brandImage('', 'mascot', 'page', 'welcome-cloud')}
            <span class="club-welcome-sticker" aria-hidden="true">${t('club.welcomeSticker')} ✦</span>
          </header>
          ${community ? `<section class="dashboard-panel community-panel club-notice"><span class="club-notice-label">${t('club.notice')}</span><span class="community-panel-icon">${icon('discord')}</span><h2>${t('community.panelTitle')}</h2><p>${t('community.panelCopy')}</p>${community}</section>` : ''}
          </div>
          <section class="dashboard-layout">
            <div class="club-project-column">
            <section class="dashboard-panel server-table-panel">
              <div class="panel-title-row">
                <h2>${icon('server')} ${t('dashboard.servers')}</h2>
                <span class="section-caption">${t('dashboard.serversHint')}</span>
              </div>
              <div data-dashboard-servers>${dashboardServerLoading()}</div>
            </section>
              <section class="dashboard-panel account-panel dashboard-account-panel">
                <h2>${icon('user')} ${t('dashboard.account')}</h2>
                <dl class="info-list">
                  <div><dt>${t('dashboard.accountName')}</dt><dd>${escapeHtml(user.discord_id)}</dd></div>
                  <div><dt>${t('dashboard.email')}</dt><dd>${escapeHtml(user.email)}</dd></div>
                  <div><dt>${t('dashboard.registeredAt')}</dt><dd>${formatShortDate(user.created_at)}</dd></div>
                  <div><dt>${t('dashboard.coins')}</dt><dd class="coin-value">${icon('coin')} ${number(user.coin)}</dd></div>
                </dl>
                <div class="panel-info-actions">
                  <button type="button" class="ghost" data-reset-password="true">${icon('refresh')} ${t('dashboard.resetPassword')}</button>
                  ${configuredLink(config.links.panel) ? `<a class="button" href="${escapeHtml(config.links.panel)}" target="_blank" rel="noreferrer">${icon('external')} ${t('dashboard.openPanel')}</a>` : ''}
                </div>
              </section>
            </div>
            <aside class="dashboard-side">
              <section class="club-resource-board"><div class="section-heading"><h2>${t('dashboard.resources')}</h2><span aria-hidden="true">✧</span></div><p class="club-resource-caption">${t('club.resourceNote')}</p><div class="dashboard-metrics">${resourceDefinitions(resources).map(resourceCard).join('')}</div><a class="button ghost club-resource-link" href="/resources" data-nav="/resources">${t('dashboard.expandResources')}${icon('arrowRight')}</a></section>
            </aside>
          </section>
          ${extra}
        </section>
      `;
    }

    function renderRedeem(logs) {
      return `
        ${pageHead(t('redeem.title'), t('redeem.subtitle'))}
        <section class="panel redeem-feature">
          <div class="redeem-illustration" aria-hidden="true">${brandImage('', 'mascot', 'panel', 'redeem-cloud')}<span>${icon('gift')}</span></div>
          <div class="redeem-content"><span class="community-kicker">${t('redeem.kicker')}</span><h2>${t('redeem.featureTitle')}</h2><p>${t('redeem.featureCopy')}</p>
            <form id="redeem-form" class="redeem-box" novalidate>
              <label class="sr-only" for="redeem-code">${t('redeem.placeholder')}</label><input id="redeem-code" name="code" placeholder="${t('redeem.placeholder')}" autocomplete="one-time-code" required />
              <button class="primary" type="submit">${icon('gift')}${t('redeem.submit')}</button>
            </form>
          </div>
        </section>
        <section class="panel">
          <h2>${t('logs.title')}</h2>
          ${logList(logs.logs.filter((log) => log.operate_type === 'redeem').slice(0, 8))}
        </section>
      `;
    }

    let orbitIndex = 0;
    function syncOrbitMenu() {
      const menu = root.querySelector('.orbit-menu');
      if (!menu) return;
      const accountDock = root.querySelector('.orbit-user');
      const mobile = mobileNavigation.matches;
      const accountHost = mobile ? root.querySelector('.mobile-topbar') : menu.parentElement;
      if (accountDock && accountHost && accountDock.parentElement !== accountHost) {
        const focused = accountDock.contains(document.activeElement) ? document.activeElement : null;
        if (mobile) accountHost.append(accountDock);
        else menu.after(accountDock);
        focused?.focus({ preventScroll: true });
      }
      if (!state.sidebarOpen) stopOrbitScroll();
      const items = [...menu.querySelectorAll('.sidebar-nav .nav-button')];
      const count = items.length;
      orbitIndex = ((orbitIndex % count) + count) % count;
      items.forEach((item, index) => {
        let distance = (index - orbitIndex + count) % count;
        if (distance > count / 2) distance -= count;
        const visible = Math.abs(distance) <= 2;
        let visualDistance = (index - (orbitPosition ?? orbitIndex)) % count;
        if (visualDistance > count / 2) visualDistance -= count;
        if (visualDistance < -count / 2) visualDistance += count;
        item.style.setProperty('--orbit-angle', `${visualDistance * 36}deg`);
        item.classList.toggle('orbit-selected', distance === 0);
        item.classList.toggle('orbit-hidden', !visible);
        item.inert = !visible || !state.sidebarOpen;
        item.setAttribute('aria-hidden', String(!visible || !state.sidebarOpen));
      });
      menu.querySelector('.sidebar-nav').inert = !state.sidebarOpen;
      const account = menu.querySelector('.sidebar-user-area');
      if (account) account.inert = !state.sidebarOpen;
      const announcement = menu.querySelector('[data-orbit-announcement]');
      const label = state.sidebarOpen ? items[orbitIndex]?.textContent.trim() : '';
      if (announcement.textContent !== label) announcement.textContent = label;
      root.querySelectorAll('[data-sidebar-toggle]').forEach(button => button.setAttribute('aria-expanded', String(state.sidebarOpen)));
    }

    function openOrbitMenu() {
      if (state.sidebarOpen) return;
      stopOrbitScroll();
      orbitLastInput = 0;
      state.userDockOpen = false;
      state.languageMenuOpen = false;
      const items = [...root.querySelectorAll('.sidebar-nav .nav-button')];
      orbitIndex = Math.max(0, items.findIndex(item => item.getAttribute('aria-current') === 'page'));
      state.sidebarOpen = true;
      syncShellState();
    }

    function stepOrbitMenu(direction, focus = false) {
      openOrbitMenu();
      stopOrbitScroll();
      orbitIndex += direction;
      syncOrbitMenu();
      if (focus) root.querySelector('.orbit-selected')?.focus({ preventScroll: true });
    }

    let orbitPosition = null;
    let orbitTarget = 0;
    let orbitFrame = 0;
    let orbitLastFrame = 0;
    let orbitLastInput = 0;
    let orbitCloseTimer = null;
    let userCloseTimer = null;
    let orbitDrag = null;
    let orbitSuppressClickUntil = 0;
    let hoverOpened = '';
    function handleOrbitPointerDown(event) {
      const menu = event.target.closest('.orbit-menu');
      if (!menu || !state.sidebarOpen || event.pointerType === 'mouse' || !event.isPrimary) return;
      orbitDrag = { id: event.pointerId, menu, x: event.clientX, y: event.clientY, previousY: event.clientY, moved: false };
    }
    function handleOrbitPointerMove(event) {
      const drag = orbitDrag;
      if (!drag || drag.id !== event.pointerId) return;
      if (!state.sidebarOpen || !drag.menu.isConnected) { orbitDrag = null; return; }
      if (!drag.moved && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 8) return;
      if (!drag.moved) {
        drag.moved = true;
        drag.menu.setPointerCapture(event.pointerId);
      }
      event.preventDefault();
      handleOrbitWheel({ target: drag.menu, deltaY: (drag.previousY - event.clientY) * 1.5, deltaMode: 0, preventDefault() {} });
      drag.previousY = event.clientY;
      orbitSuppressClickUntil = performance.now() + 500;
    }
    function handleOrbitPointerEnd(event) {
      if (!orbitDrag || orbitDrag.id !== event.pointerId) return;
      const drag = orbitDrag;
      orbitDrag = null;
      if (drag.menu.hasPointerCapture(event.pointerId)) drag.menu.releasePointerCapture(event.pointerId);
      if (drag.moved) orbitSuppressClickUntil = performance.now() + 500;
    }
    function stopOrbitScroll() {
      if (orbitFrame) cancelAnimationFrame(orbitFrame);
      orbitFrame = 0;
      orbitPosition = null;
      root.querySelector('.orbit-menu')?.classList.remove('orbit-scrolling');
    }

    function animateOrbitScroll(now) {
      orbitFrame = 0;
      if (!state.sidebarOpen || document.hidden || !root.querySelector('.orbit-menu')) { stopOrbitScroll(); return; }
      const elapsed = Math.min(now - orbitLastFrame, 64);
      orbitLastFrame = now;
      const settling = now - orbitLastInput > 320;
      const destination = settling ? Math.round(orbitTarget) : orbitTarget;
      // Follow every wheel delta; align to a slot only after the input stream ends.
      orbitPosition += (destination - orbitPosition) * (1 - Math.exp(-elapsed / (settling ? 115 : 75)));
      if (motionPreference.matches || (settling && Math.abs(destination - orbitPosition) < .002)) {
        orbitIndex = Math.round(orbitTarget);
        orbitPosition = orbitIndex;
        syncOrbitMenu();
        // Commit the aligned angle before restoring keyboard/click CSS transitions.
        const selected = root.querySelector('.orbit-selected');
        if (selected) getComputedStyle(selected).getPropertyValue('--orbit-angle');
        stopOrbitScroll();
        return;
      }
      orbitIndex = Math.round(orbitPosition);
      syncOrbitMenu();
      orbitFrame = requestAnimationFrame(animateOrbitScroll);
    }

    function handleOrbitWheel(event) {
      if (!state.sidebarOpen || !event.target.closest('.orbit-menu')) return;
      if (event.ctrlKey || !event.deltaY) return;
      event.preventDefault();
      const now = performance.now();
      orbitLastInput = now;
      if (orbitPosition === null) {
        orbitPosition = orbitIndex;
        orbitTarget = orbitPosition;
        orbitLastFrame = now;
      }
      const pixels = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 300 : 1);
      orbitTarget += Math.max(-240, Math.min(240, pixels)) / 120;
      if (motionPreference.matches) {
        orbitIndex = Math.round(orbitTarget);
        orbitPosition = orbitIndex;
        syncOrbitMenu();
        return;
      }
      root.querySelector('.orbit-menu')?.classList.add('orbit-scrolling');
      if (!orbitFrame) orbitFrame = requestAnimationFrame(animateOrbitScroll);
    }



    function onKeydown(event) {
      if (event.target.closest('.orbit-user') && !event.target.closest('.language-popover') && ['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight'].includes(event.key)) {
        event.preventDefault();
        state.userDockOpen = true;
        syncShellState();
        const options = [...root.querySelectorAll('.orbit-user [data-theme-toggle], .orbit-user [data-language-menu], .orbit-user [data-logout]')];
        const index = options.indexOf(document.activeElement);
        const direction = ['ArrowDown', 'ArrowRight'].includes(event.key) ? 1 : -1;
        options[(index + direction + options.length) % options.length]?.focus({ preventScroll: true });
        return true;
      }
      if (event.target.closest('.orbit-menu') && ['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key) && !event.target.closest('.sidebar-user-area')) {
        event.preventDefault();
        if (event.key === 'Home' || event.key === 'End') {
          openOrbitMenu();
          stopOrbitScroll();
          orbitIndex = event.key === 'Home' ? 0 : root.querySelectorAll('.sidebar-nav .nav-button').length - 1;
          syncOrbitMenu();
          root.querySelector('.orbit-selected')?.focus({ preventScroll: true });
        } else stepOrbitMenu(event.key === 'ArrowDown' ? 1 : -1, true);
        return true;
      }
    }

    function attachNavigation() {
      document.addEventListener('wheel', handleOrbitWheel, { passive: false });
      document.addEventListener('pointerdown', handleOrbitPointerDown);
      document.addEventListener('pointermove', handleOrbitPointerMove, { passive: false });
      document.addEventListener('pointerup', handleOrbitPointerEnd);
      document.addEventListener('pointercancel', handleOrbitPointerEnd);
      document.addEventListener('click', event => {
        if (performance.now() < orbitSuppressClickUntil && event.target.closest('.orbit-menu')) {
          event.preventDefault();
          event.stopImmediatePropagation();
          return;
        }
        // Hover already opened this menu, so the first mouse click keeps it open and the next one closes it.
        const menuState = event.target.closest('.orbit-trigger') ? 'sidebarOpen' : event.target.closest('[data-user-toggle]') ? 'userDockOpen' : '';
        if (menuState && menuState === hoverOpened && event.detail) state[menuState] = false;
        hoverOpened = '';
      }, true);
      document.addEventListener('pointerover', event => {
        if (event.target.closest('.orbit-menu')) clearTimeout(orbitCloseTimer);
        if (event.target.closest('.orbit-user')) clearTimeout(userCloseTimer);
        const trigger = event.target.closest('.orbit-trigger, [data-user-toggle]');
        if (event.pointerType !== 'mouse' || !trigger || trigger.contains(event.relatedTarget) || window.matchMedia('(max-width: 980px)').matches) return;
        const menuState = trigger.matches('.orbit-trigger') ? 'sidebarOpen' : 'userDockOpen';
        hoverOpened = state[menuState] ? '' : menuState;
        if (!hoverOpened) return;
        if (menuState === 'sidebarOpen') openOrbitMenu();
        else {
          state.sidebarOpen = false;
          state.userDockOpen = true;
          state.languageMenuOpen = false;
          syncShellState();
        }
      });
      document.addEventListener('pointerout', event => {
        const menu = event.target.closest('.orbit-menu');
        if (menu && !menu.contains(event.relatedTarget) && !menu.contains(document.activeElement) && !window.matchMedia('(max-width: 980px)').matches) {
          clearTimeout(orbitCloseTimer);
          orbitCloseTimer = setTimeout(() => {
            if (menu.isConnected && !menu.matches(':hover') && !menu.contains(document.activeElement)) { state.sidebarOpen = false; syncShellState(); }
          }, 180);
        }
        const account = event.target.closest('.orbit-user');
        if (account && !account.contains(event.relatedTarget) && !window.matchMedia('(max-width: 980px)').matches) {
          clearTimeout(userCloseTimer);
          userCloseTimer = setTimeout(() => {
            if (account.isConnected && !account.matches(':hover') && !account.contains(document.activeElement)) { state.userDockOpen = false; state.languageMenuOpen = false; syncShellState(); }
          }, 220);
        }
      });
      document.addEventListener('focusout', event => {
        const menu = event.target.closest('.orbit-menu');
        if (menu) queueMicrotask(() => {
          if (menu.isConnected && !menu.contains(document.activeElement) && !menu.matches(':hover') && !window.matchMedia('(max-width: 980px)').matches) { state.sidebarOpen = false; syncShellState(); }
        });
        const account = event.target.closest('.orbit-user');
        if (account) queueMicrotask(() => {
          if (account.isConnected && !account.contains(document.activeElement) && !account.matches(':hover')) { state.userDockOpen = false; state.languageMenuOpen = false; syncShellState(); }
        });
      });
      const syncMotion = () => {
        if (document.hidden || motionPreference.matches) cancelRouteFlight();
        stopOrbitScroll();
        if (state.sidebarOpen) syncOrbitMenu();
        document.body.classList.toggle('motion-paused', document.hidden);
        cleanupCommunityMotion();
        if (motionPreference.matches) root.querySelectorAll('.reveal-in').forEach((node) => node.classList.remove('reveal-in'));
        else if (!document.hidden) initCommunityMotion();
      };
      document.addEventListener('visibilitychange', syncMotion);
      motionPreference.addEventListener('change', syncMotion);
      pointerPreference.addEventListener('change', syncMotion);
    }

    return {
      messages, renderLogin, renderShell: shell, renderDashboard, renderRedeem, onKeydown, attachNavigation,
      mount: (scope) => { holdPageHeight(scope); initCommunityMotion(scope); },
      unmount: (scope) => { rememberPageHeight(scope); cleanupCommunityMotion(scope); }, cancelNavigation: cancelRouteFlight,
      syncNavigation: syncOrbitMenu, openNavigation: openOrbitMenu, stepNavigation: stepOrbitMenu, closeNavigation: stopOrbitScroll,
      navigateFromMenu(link) {
        if (!link.closest(".orbit-menu")) return false;
        navigateWithCloud(link.dataset.nav);
        return true;
      },
      emptyArt: () => brandImage("", "mascot", "panel", "empty-cloud"),
      startupArt: () => brandImage("", "mascot", "page", "startup-cloud"),
      // Each feedback mood reuses the mascot: sparkles wait for something new, drizzle marks a failure,
      // signal ripples search for the connection, and a sticker names searches and locked areas.
      feedbackArt: (kind) => {
        const effects = {
          empty: '<span class="cloud-feedback-sparkles"><i>✦</i><i>✧</i><i>✦</i></span>',
          error: '<span class="cloud-feedback-rain"><i></i><i></i><i></i><i></i></span>',
          offline: '<span class="cloud-feedback-signal"><i></i><i></i></span>',
        };
        const stickers = { error: 'alert', offline: 'offline', search: 'search', locked: 'lock' };
        const sticker = stickers[kind] ? `<span class="cloud-feedback-sticker">${icon(stickers[kind])}</span>` : '';
        return `<span class="cloud-feedback cloud-feedback-${escapeHtml(kind)}"><span class="cloud-feedback-body">${brandImage("", "mascot", "panel", "cloud-feedback-mascot")}${effects[kind] || ''}${sticker}</span><span class="cloud-feedback-shadow"></span></span>`;
      },
      loadingArt: () => `<span class="cloud-loader">${brandImage("", "mascot", "panel", "cloud-loader-mascot")}<span class="cloud-loader-wind"><i></i><i></i><i></i></span><span class="cloud-loader-shadow"></span></span>`,
      brandAsset(resolved) {
        const filename = resolved.split("/").at(-1);
        return bundledBrand.has(filename) && resolved === "/assets/brand/" + filename ? new URL("assets/" + filename, base).pathname : resolved;
      },
    };
  };
})();
