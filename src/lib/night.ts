import { disturbances, evidence, sideDeals, type Expression, type RecordChoice } from './lies-story';
import { audio } from './audio';

const tiers = [
  {name:'First Pour', size:6, cost:2},
  {name:'On Credit', size:8, cost:3},
  {name:'The Ledger', size:9, cost:4},
  {name:'Double Vision', size:11, cost:5},
  {name:'Last Call', size:12, cost:6},
];

const english = [
  ["Fifteen hands. Lose one and we start over. Don’t worry. I forget every face.", "Two moves. You’d be surprised how many people ask for a third.", "There. Now we both know the rules."],
  ["You’re looking at the lights. I’d look at the wires.", "Same move twice? That’s a very expensive way to stand still.", "Keep that trick. I’ll pretend I didn’t see it."],
  ["Last easy one. Shall I put it on your tab?", "I like the quiet just before you click.", "Three down. You can still walk away."],
  ["I poured you one more move. How generous of me.", "I didn’t say I poured it for free.", "You counted the cost. Good."],
  ["A dark lamp can be a perfectly good first move.", "Funny how often you have to make things worse.", "You’re getting comfortable. I can fix that."],
  ["Ever wonder who lit these in the first place?", "Careful. One more and I might tell you.", "I did. You asked me to."],
  ["Half the table swears the order matters.", "Try the same moves backwards in your head.", "Same ending. Different alibi."],
  ["Eight already? I could swear we just met.", "I know that pause. You’re counting again.", "No, I don’t remember you. Lucky guess."],
  ["One lamp, three wires. Tell me which one you trust.", "I’d offer advice, but you’ve heard me lie.", "You didn’t need me. How rude."],
  ["Five moves. Keep the change if you can.", "You can’t. That was the joke.", "Exactly five. We’re square."],
  ["Want to hear a secret? I used to sit on your side.", "I had my hand over that very light.", "Then somebody offered me this chair."],
  ["Look at us. You chase the dark and I keep the lights on.", "Which of us do you think is winning?", "Three more. Don’t answer yet."],
  ["Last call. I saved the difficult questions for you.", "That little red light is starting to look lonely.", "Thirteen. I’ve never liked that number."],
  ["If you win, what happens to the girl in the picture?", "Go on. I’m only ink.", "One last hand. Let me look at you."],
  ["When the last light goes out, I’ll forget you. I promise.", "Take your time. This is the part I hate.", "There. I don’t remember you at all."],
];

const pick = (n:number) => Math.floor(Math.random()*n);
const bit = (i:number) => 1 << i;

// Build the table once per tier. In a full-rank graph each press set is unique.
// Every repeated pair cancels, so a set of k distinct presses costs exactly k.
function pool({size, cost}:typeof tiers[number]) {
  const ring=size-1;
  const layouts=[];
  for (let spokes=1; spokes<bit(ring); spokes++) {
    const masks=Array.from({length:size},(_,i)=>bit(i));
    function link(a:number,b:number) {
      masks[a]|=bit(b);
      masks[b]|=bit(a);
    }
    for (let i=0;i<ring;i++) {
      link(i,(i+1)%ring);
      if (spokes & bit(i)) link(i,ring);
    }
    const basis=new Map<number,number>();
    for (let row of masks) {
      while (row) {
        const pivot=row & -row;
        if (!basis.has(pivot)) {basis.set(pivot,row);break;}
        row^=basis.get(pivot)!;
      }
    }
    if (basis.size===size) layouts.push(masks);
  }
  return {layouts,cost};
}
const pools=tiers.map(pool);

export function deal() {
  return pools.flatMap(({layouts,cost})=>{
    const available=layouts.slice();
    return Array.from({length:3},()=>{
      const [masks]=available.splice(pick(available.length),1);
      const choices=masks.slice();
      let initial=0;
      for(let i=0;i<cost;i++) initial^=choices.splice(pick(choices.length),1)[0];
      return {masks,initial,cost};
    });
  });
}

export function startEcho() {
  const dialog=document.querySelector<HTMLDialogElement>('#echo')!;
  const board=dialog.querySelector<HTMLElement>('.board')!;
  const svg=board.querySelector('svg')!;
  const next=dialog.querySelector<HTMLButtonElement>('#next')!;
  const speech=dialog.querySelector<HTMLElement>('.speech')!;
  const speechText=dialog.querySelector<HTMLElement>('#speech')!;
  const announcement=dialog.querySelector<HTMLElement>('#speech-announcement')!;
  const game=dialog.querySelector('section')!;
  const close=dialog.querySelector<HTMLButtonElement>('form button')!;
  const rules=dialog.querySelector<HTMLElement>('#house-rules')!;
  const acceptRules=dialog.querySelector<HTMLButtonElement>('#accept-rules')!;
  const prologue=dialog.querySelector<HTMLElement>('#prologue')!;
  const riddle=prologue.querySelector<HTMLElement>('.riddle')!;
  const gate=prologue.querySelector<HTMLElement>('.gate')!;
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  const write=(id:string,value:string|number)=>{dialog.querySelector('#'+id)!.textContent=String(value);};

  let soundOn=false;
  let typeTimer=0;
  let currentLine='';
  const say=(line:string, expression:Expression='neutral')=>{
    currentLine=line;
    dialog.dataset.expression=expression;
    clearInterval(typeTimer);
    announcement.textContent=line;
    speechText.textContent='';
    speech.classList.remove('pop');
    void speech.offsetWidth;
    if(reduce.matches) { speechText.textContent=line; return; }
    speech.classList.add('pop');
    let i=0;
    typeTimer=window.setInterval(()=>{
      i++;
      speechText.textContent=line.slice(0,i);
      if(i>=line.length) { clearInterval(typeTimer); typeTimer=0; }
    },26);
  };
  const lamps:HTMLButtonElement[]=[];
  const links:{a:number;b:number;line:SVGLineElement}[]=[];
  let puzzles=deal(), round=0, moves=0, state=0, last=-1;
  let phase:'playing'|'encounter'|'failed'|'clear'|'skipped'|'dead'|'ending'='playing';
  let endingTimer=0;

  const moveHistory:number[]=[];
  const undoButton=dialog.querySelector<HTMLButtonElement>('#undo-move')!;
  const incidentBack=dialog.querySelector<HTMLButtonElement>('#incident-back')!;
  const incident=dialog.querySelector<HTMLElement>('#incident')!;
  const keepButton=dialog.querySelector<HTMLButtonElement>('#incident-keep')!;
  const burnButton=dialog.querySelector<HTMLButtonElement>('#incident-burn')!;
  const disturbance=dialog.querySelector<HTMLElement>('#disturbance')!;
  const records=new Set<RecordChoice>();
  let evidenceOrder=shuffle(Object.keys(evidence) as RecordChoice[]);
  let ambient=shuffle([...disturbances]);
  let ambientRounds=drawAmbientRounds();
  let extraDeals=drawSideDeals();
  let skipped=0;
  let nameHer=false;
  const ending=dialog.querySelector<HTMLElement>('#ending')!;
  const deathActions=dialog.querySelector<HTMLElement>('#death-actions')!;

  function drawSideDeals() {
    const slots=shuffle([3+pick(2),6+pick(2),9+pick(2),12+pick(2)]).slice(0,2);
    const scenes=shuffle([...sideDeals]);
    return new Map(slots.map((slot,i)=>[slot,scenes[i]]));
  }

  function shuffle<T>(items:T[]) {
    for(let i=items.length-1;i>0;i--) {
      const j=pick(i+1);
      [items[i],items[j]]=[items[j],items[i]];
    }
    return items;
  }

  function drawAmbientRounds() {
    return new Set([1,3+pick(2),6+pick(2),9+pick(2),12+pick(2)]);
  }

  function resetStory() {
    records.clear();
    evidenceOrder=shuffle(Object.keys(evidence) as RecordChoice[]);
    ambient=shuffle([...disturbances]);
    ambientRounds=drawAmbientRounds();
    extraDeals=drawSideDeals();
    skipped=0;
    nameHer=false;
  }

  function showDisturbance(text:string) {
    disturbance.hidden=false;
    disturbance.textContent=text;
  }

  function cueHorror() {
    if(soundOn) audio.unease();
    if(!reduce.matches) {
      dialog.querySelector('.art')!.animate(
        [{filter:'contrast(1)'},{filter:'contrast(1.28)'},{filter:'contrast(1)'}],
        {duration:640},
      );
    }
  }

  function encounter(title:string, description:string, choices:[string,string], choose:(keep:boolean)=>void, back?:()=>void) {
    phase='encounter';
    incident.hidden=false;
    board.inert=true;
    write('incident-title',title);
    write('incident-description',description);
    keepButton.textContent=choices[0];
    burnButton.textContent=choices[1];
    incidentBack.hidden=!back;
    incidentBack.onclick=()=>{
      if(phase==='encounter' && !game.inert) back?.();
    };
    function resolve(keep:boolean) {
      if(phase!=='encounter' || game.inert) return;
      incident.hidden=true;
      board.inert=false;
      phase='playing';
      choose(keep);
      if(game.inert) return;
      render();
      if(!board.inert && !lamps[0].disabled) lamps[0].focus({preventScroll:true});
    }
    keepButton.onclick=()=>resolve(true);
    burnButton.onclick=()=>resolve(false);
    cueHorror();
    if(!game.inert) keepButton.focus({preventScroll:true});
  }

  function beginSideDeal(scene:typeof sideDeals[number]) {
    say(scene.greeting,'disappointed');
    encounter(scene.title,scene.opening,[scene.engage,scene.withdraw],engage=>{
      if(!engage) {
        say(scene.refusal);
        return;
      }
      say(scene.reply,'smile');
      encounter(scene.title,scene.offer,[scene.safe,scene.fatal],takePass=>{
        if(!takePass) {
          die(scene);
          return;
        }
        skipped++;
        phase='skipped';
        say('The house will remember who played that hand.','smile');
        showDisturbance(scene.escaped);
        write('report','Hand skipped. The perfect-run achievement is no longer available this run.');
        next.textContent='Next hand →';
        if(soundOn) audio.stop();
      },()=>beginSideDeal(scene));
    });
  }

  function die(scene:typeof sideDeals[number]) {
    phase='dead';
    say(scene.lastWords,'horror');
    if(soundOn) audio.stop(.2);
    cueHorror();
    write('ending-tag','DEATH ENDING');
    write('ending-title',scene.deathTitle);
    write('ending-note',scene.death);
    ending.classList.add('lie');
    deathActions.hidden=false;
    ending.hidden=false;
    game.inert=true;
    ending.focus();
  }

  function restartRun() {
    puzzles=deal();
    resetStory();
    round=0;
    ending.hidden=true;
    ending.classList.remove('lie');
    deathActions.hidden=true;
    game.inert=false;
    const curtain=dialog.querySelector('.curtain')!;
    curtain.replaceWith(curtain.cloneNode(true));
    dialog.scrollTop=0;
    show();
  }

  dialog.querySelector<HTMLButtonElement>('#death-retry')!.onclick=()=>{
    restartRun();
    if(soundOn) audio.start();
    lamps[0].focus({preventScroll:true});
  };

  function beginStoryBeat() {
    const dealScene=extraDeals.get(round);
    if(dealScene) {
      beginSideDeal(dealScene);
      return;
    }
    const recordIndex=[2,5,8].indexOf(round);
    if(recordIndex!==-1) {
      const record=evidenceOrder[recordIndex];
      const scene=evidence[record];
      say(scene.line,'disappointed');
      encounter(scene.title,scene.description,[scene.keep,scene.burn],keep=>{
        if(keep) records.add(record);
        showDisturbance(keep?scene.kept:scene.burned);
        say(keep?'You heard me. Tell me you heard someone else.':'Good. Something can disappear twice.','smile');
      });
      return;
    }
    if(round===11) {
      showDisturbance(records.size===3
        ? 'The voice, the signature and the receipt agree. Zheyu was the first perfect player. The house made another host from her.'
        : 'The blank places in the ledger line up with the things you let her take.');
      say(records.size===3?'I had your chair. Then the house kept my name and gave me hers.':'The house only copies the parts of you it needs.','disappointed');
      cueHorror();
      return;
    }
    if(round===14) {
      say('The last coin takes a signature. You can use mine or leave the line blank.','smile');
      encounter('The last signature','The receipt has a space for whoever will be remembered.',
        ['Say Zheyu’s name','Leave the line blank'],keep=>{
          nameHer=keep;
          showDisturbance(keep?'You say the name across the table. Only the portrait blinks.':'You leave the line blank. Ink gathers beneath it.');
          say(keep?'I had almost forgotten how that sounded.':'Blank is a kind of permission.',keep?'disappointed':'horror');
          if(!keep) cueHorror();
        });
      return;
    }
    if(ambientRounds.has(round)) {
      const scene=ambient.pop()!;
      showDisturbance(scene.description);
      say(scene.line,scene.face);
      cueHorror();
    }
  }

  function highlight(index:number) {
    const mask=phase==='playing'?puzzles[round].masks[index]||0:0;
    lamps.forEach((lamp,i)=>lamp.classList.toggle('marked',!!(mask & bit(i))));
    links.forEach(({a,b,line})=>line.classList.toggle('hot',!!mask && (a===index || b===index)));
  }

  function finish() {
    phase='ending';
    if(skipped===0) {
      try { localStorage.setItem('echo-perfect','1'); } catch {}
    }
    write('ending-tag',skipped?'DEAL CLOSED':'ACHIEVEMENT UNLOCKED');
    write('ending-title',skipped?'The House Keeps the Change':'An Echo Remains');
    write('ending-note',skipped
      ? (15-skipped)+' hands played · '+skipped+' played in your place'
      : '15 perfect hands · 60 moves');
    const end=ending;
    end.hidden=false;
    end.focus();
    game.inert=true;
    endingTimer=window.setTimeout(()=>{
      write('ending-tag','LIE');
      write('ending-title','“I don’t remember you at all.”');
      write('ending-note',nameHer
        ? (records.size===3
          ? 'Zheyu answers from the portrait. The ledger has to release her. The house still keeps one perfect hand in your handwriting.'
          : 'Someone answers to Zheyu. The voice comes from the portrait, then from your side of the table.')
        : 'I kept every move. Now the next visitor will hear me say it in your voice.');
      end.classList.add('lie');
      endingTimer=window.setTimeout(returnHome,3800);
    },3000);
  }

  function returnHome() {
    audio.stop(0.4);
    clearTimeout(endingTimer);
    if(skipped===0) { try { sessionStorage.setItem('echo-return','1'); } catch {} }
    window.location.replace('/');
  }

  let rulesRead=false;
  try { rulesRead=localStorage.getItem('lies-rules-read')==='1'; } catch {}

  acceptRules.onclick=()=>{
    rulesRead=true;
    try { localStorage.setItem('lies-rules-read','1'); } catch {}
    rules.hidden=true;
    enterGame();
  };

  let introTimer=0;
  let advancingTimer=0;

  function finishIntro(on:boolean) {
    soundOn=on;
    if(soundOn && (phase==='playing' || phase==='encounter')) audio.start();
    prologue.hidden=true;
    if(!rulesRead) {
      rules.hidden=false;
      rules.scrollTop=0;
      rules.querySelector<HTMLElement>('#rules-title')!.focus({preventScroll:true});
      return;
    }
    enterGame();
  }

  function enterGame() {
    game.inert=false;
    if(!lamps.length) show();
    else say(currentLine,dialog.dataset.expression as Expression);
    if(phase==='encounter') keepButton.focus({preventScroll:true});
    else if(phase==='playing') lamps[0].focus({preventScroll:true});
    else next.focus({preventScroll:true});
  }

  gate.querySelectorAll<HTMLButtonElement>('button[data-sound]').forEach(button=>{
    button.onclick=()=>finishIntro(button.dataset.sound==='on');
  });

  function runIntro() {
    game.inert=true;
    prologue.hidden=false;
    gate.hidden=true;
    riddle.hidden=true;
    close.focus({preventScroll:true});
    introTimer=window.setTimeout(()=>{
      riddle.hidden=false;
      introTimer=window.setTimeout(()=>{
        riddle.hidden=true;
        gate.hidden=false;
        gate.querySelector<HTMLButtonElement>('button')!.focus({preventScroll:true});
      },5000);
    },reduce.matches?0:1660);
  }

  function render() {
    lamps.forEach((lamp,i)=>{
      lamp.setAttribute('aria-pressed',String(!!(state & bit(i))));
      lamp.disabled=phase!=='playing';
    });
    write('moves',moves);
    undoButton.hidden=!moves || (phase!=='playing' && phase!=='failed' && phase!=='clear');
    next.hidden=phase==='playing' || phase==='encounter' || phase==='dead';
    if(phase==='playing' || phase==='encounter') return;
    highlight(-1);
    if (phase==='clear' && soundOn) {
      next.disabled=true;
      advancingTimer=window.setTimeout(()=>{
        next.disabled=false;
        if (dialog.open) next.focus({preventScroll:true});
      },1200);
    } else {
      next.focus({preventScroll:true});
    }
  }

  let repeated=false, loss=0;
  function updateText() {
    const tier=Math.floor(round/3);
    const lines=english[round];
    write('tier','Tier '+(tier+1)+' / 5 · '+tiers[tier].name);
    lamps.forEach((lamp,i)=>{
      const neighbors=puzzles[round].masks.flatMap((_,j)=>j!==i && (puzzles[round].masks[i]&bit(j))?[j+1]:[]);
      lamp.setAttribute('aria-label','Node '+(i+1)+', linked to '+neighbors.join(', '));
    });
    if(phase==='clear') {
      say(lines[2],round===14?'horror':round>=11?'smile':'neutral');
      write('report',round===14?'15 / 15 · The house owes you.':'Perfect clear');
      next.textContent=round===14?(skipped?'End the deal →':'Collect →'):'Next hand →';
    } else if(phase==='failed') {
      say([
        'No credit, darling. Back to the first hand.',
        'I’ll clear the table. You can keep the regret.',
        'That was the last move. Shall we meet again?'
      ][loss],'disappointed');
      write('report','Out of moves. Undo a move to try again, or start a new run.');
      next.textContent='Start over →';
    } else {
      write('report','Clear the hand in its minimum moves. You can undo before moving on.');
      say(!moves?lines[0]:repeated?'Right back where you were. Two moves poorer.':
        moves===1?lines[1]:moves===puzzles[round].cost-1?'One left. Make it count.':
        'Still thinking? I can wait.',round===0 && !moves?'resting':'neutral');
    }
  }

  function flipCoins(mask:number, origin:number) {
    if (reduce.matches) return;
    lamps.forEach((lamp, i) => {
      if (!(mask & bit(i))) return;
      const coin=lamp.querySelector<HTMLElement>('.coin')!;
      const start=state & bit(i) ? 0 : 180;
      coin.getAnimations().forEach(animation=>animation.cancel());
      coin.animate([
        {transform:'rotateY('+start+'deg)'},
        {transform:'translateY(-3px) rotateY('+(start+92)+'deg)', offset:0.48},
        {transform:'rotateY('+(start+180)+'deg)'},
      ],{duration:280,delay:i===origin?0:48,fill:'backwards',easing:'ease-in-out'});
    });
  }

  function press(index:number) {
    if(phase!=='playing') return;
    const {masks,cost}=puzzles[round];
    moveHistory.push(index);
    state^=masks[index];
    flipCoins(masks[index],index);
    if(soundOn) audio.flip();
    moves++;
    repeated=last===index;
    last=index;
    if(!state) { phase='clear'; if(soundOn) { audio.snap(); audio.stop(); } }
    else if(moves===cost) { phase='failed'; loss=pick(3); if(soundOn) audio.stop(); }
    updateText();
    render();
  }

  function show() {
    const {initial,masks,cost}=puzzles[round];
    const ring=masks.length-1;
    phase='playing';
    moves=0;
    moveHistory.length=0;
    last=-1;
    state=initial;
    disturbance.hidden=true;
    incident.hidden=true;
    board.inert=false;
    write('stage',String(round+1).padStart(2,'0')+' / 15');
    write('minimum',cost);
    const coords=masks.map((_,i)=>{
      const angle=i*2*Math.PI/ring-Math.PI/2;
      return i===ring?[200,200]:[200+155*Math.cos(angle),200+155*Math.sin(angle)];
    });
    svg.replaceChildren();
    lamps.forEach(l=>l.remove());
    lamps.length=links.length=0;
    coords.forEach(([x,y],i)=>{
      const lamp=document.createElement('button');
      const coin=document.createElement('span');
      coin.className='coin';
      coin.setAttribute('aria-hidden','true');
      for (const face of ['coin-face','coin-face coin-lit']) {
        const surface=document.createElement('span');
        surface.className=face;
        coin.append(surface);
      }
      lamp.append(coin);
      lamp.style.left=x/4+'%';
      lamp.style.top=y/4+'%';
      masks.forEach((_,j)=>{
        if(i===j || !(masks[i]&bit(j))) return;
        if(j<i) return;
        const line=document.createElementNS('http://www.w3.org/2000/svg','line');
        for(const [k,key] of [[i,'1'],[j,'2']] as const) {
          line.setAttribute('x'+key,String(coords[k][0]));
          line.setAttribute('y'+key,String(coords[k][1]));
        }
        svg.append(line);
        links.push({a:i,b:j,line});
      });
      lamp.onpointerenter=lamp.onfocus=()=>highlight(i);
      lamp.onpointerleave=lamp.onblur=()=>highlight(-1);
      lamp.onclick=()=>press(i);
      board.append(lamp);
      lamps.push(lamp);
    });
    updateText();
    beginStoryBeat();
    render();
  }
  undoButton.onclick=()=>{
    if(game.inert || undoButton.hidden || !moveHistory.length) return;
    const restartMusic=phase==='failed' || phase==='clear';
    const index=moveHistory.pop()!;
    const mask=puzzles[round].masks[index];
    state^=mask;
    moves=moveHistory.length;
    last=moveHistory.at(-1) ?? -1;
    repeated=moves>1 && last===moveHistory[moves-2];
    clearTimeout(advancingTimer);
    next.disabled=false;
    phase='playing';
    flipCoins(mask,index);
    if(soundOn) {
      if(restartMusic) audio.start();
      audio.flip();
    }
    updateText();
    render();
    lamps[index].focus({preventScroll:true});
  };

  next.onclick=()=>{
    if(next.disabled) return;
    if(phase==='failed') restartRun();
    else if(phase==='clear' || phase==='skipped') {
      if(round===14) {finish();return;}
      round++;
      show();
    } else return;
    if(soundOn) audio.start();
    if(!board.inert) lamps[0].focus({preventScroll:true});
  };
  dialog.addEventListener('close',()=>{
    if(phase==='ending') { returnHome(); return; }
    if(phase==='dead') {
      puzzles=deal();
      resetStory();
      round=0;
      phase='playing';
      lamps.length=0;
      board.querySelectorAll('button').forEach(button=>button.remove());
      ending.hidden=true;
      deathActions.hidden=true;
      ending.classList.remove('lie');
    }
    clearInterval(typeTimer);
    typeTimer=0;
    audio.stop(0.12);
    soundOn=false;
    clearTimeout(introTimer);
    clearTimeout(advancingTimer);
    next.disabled=false;
    prologue.hidden=true;
    rules.hidden=true;
    game.inert=false;
  });
  const poster=document.querySelector<HTMLButtonElement>('.poster')!;
  poster.onclick=()=>{
    dialog.showModal();
    runIntro();
  };
  poster.disabled=false;
}
