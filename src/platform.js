let sdk;
let playing=false;
export async function connectPlatform() {
  // The local build runs independently of the hosted SDK.
  const host = location.hostname;
  const referrer = document.referrer;
  if (!/(^|\.)crazygames(?:usercontent)?\.com$/.test(host) && !/^https:\/\/([\w-]+\.)*crazygames\.com\//.test(referrer) && !window.CrazyGames) return;
  if (!window.CrazyGames) {
    await new Promise((resolve)=>{
      const script=document.createElement('script');
      script.src='https://sdk.crazygames.com/crazygames-sdk-v3.js';
      const timer=setTimeout(resolve,3300);
      script.onload=script.onerror=()=>{
        clearTimeout(timer);
        resolve();
      };
      document.head.append(script);
    });
  }
  const candidate=window.CrazyGames?.SDK;
  if (!candidate) return;
  const ready=await new Promise((resolve)=>{
    const timeout=setTimeout(()=>resolve(false),3300);
    Promise.resolve().then(()=>candidate.init()).then(
      ()=>{clearTimeout(timeout);resolve(true);},
      ()=>{clearTimeout(timeout);resolve(false);},
    );
  });
  if (!ready || candidate.environment==='disabled') return;
  sdk=candidate;
  if(playing) sdk.game.gameplayStart();
  return sdk;
}

export function gameplay(active) {
  if (active===playing) return;
  playing=active;
  try {
    if (active) sdk?.game.gameplayStart();
    else sdk?.game.gameplayStop();
  } catch (error) { console.warn('Platform event',error); }
}
