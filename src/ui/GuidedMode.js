import '../styles/guided-mode.css';

// Each step: [what to do, common mistake to avoid]
const GUIDES = {
  'lami-theorem': [
    ['Set three forces and let the joint come to rest.', 'Reading before the system has settled.'],
    ['Note the forces P, Q and R.', 'Mixing mass (kg) with force (N).'],
    ['Measure α, β and γ, each opposite its own force.', 'Using the adjacent angle. The three must add to 360°.'],
    ['Compare P/sin α, Q/sin β and R/sin γ.', 'Calculator left in radian mode.'],
  ],
  'polygon-forces': [
    ['Apply the weights and wait for equilibrium.', 'Recording while the ring is still moving.'],
    ['Note each force and its angle from the +X axis.', 'Mixing clockwise and anticlockwise angles.'],
    ['Resolve every force into Fx and Fy.', 'Losing the sign in the 2nd, 3rd or 4th quadrant.'],
    ['Check that ΣFx and ΣFy are close to zero.', 'Rounding too early.'],
  ],
  'bell-crank-lever': [
    ['Note the zero reading before loading.', 'Forgetting to subtract the zero error.'],
    ['Hang the load and level the lever.', 'Taking readings with a tilted arm.'],
    ['Record W, P and both arm lengths.', 'Using slant length instead of perpendicular distance.'],
    ['Compare W × L1 with P × L2.', 'Mixing mm and m.'],
  ],
  'simply-supported-beam': [
    ['Place the loads on the span.', 'Putting a load outside the span.'],
    ['Measure every distance from support A.', 'Measuring some distances from B.'],
    ['Take moments about A to find RB.', 'Leaving out a load.'],
    ['Find RA and check RA + RB = ΣW.', 'Ignoring the self-weight calibration.'],
  ],
  'friction': [
    ['Set the block on the plane at a small angle.', 'Starting with a steep plane.'],
    ['Increase the angle or pull slowly until it just moves.', 'Going past limiting equilibrium.'],
    ['Record the angle, weight and pull.', 'Confusing mass with weight.'],
    ['Calculate μ and repeat for another load.', 'Calculator left in radian mode.'],
  ],
  'projectile-motion': [
    ['Set both masses, release height h and table height y.', 'Confusing h with y.'],
    ['Release ball A and record both landing ranges.', 'Swapping the two ranges.'],
    ['Find the velocities from the ranges and uA from h.', 'Ignoring the sign if ball A rebounds.'],
    ['e = (vB − vA) / (uA − uB).', 'Inverting separation and approach.'],
  ],
  'restitution': [
    ['Choose the ball and plate, then set the drop height h0.', 'Changing the reference point between trials.'],
    ['Drop the ball and read the rebound height h1.', 'Measuring from the top once and the bottom next.'],
    ['Calculate e = √(h1/h0).', 'Forgetting the square root.'],
    ['Repeat and average. e should lie from 0 to 1.', 'Relying on a single drop.'],
  ],
  'truss-reactions': [
    ['Note the supports, joints and applied loads.', 'Giving a roller support a reaction along its rolling direction.'],
    ['Find reactions using ΣFx = 0, ΣFy = 0 and ΣM = 0.', 'Missing the horizontal pin reaction.'],
    ['Solve joint by joint, starting with two unknowns or fewer.', 'Starting at a joint with three unknowns.'],
    ['Label each member tension or compression.', 'Reversing the sign convention.'],
  ],
  'icr-slider-crank': [
    ['Set the crank angle and speed.', 'Mixing rpm with rad/s.'],
    ['Mark the velocity directions at the crank pin and slider.', 'Drawing the crank pin velocity along the crank.'],
    ['Draw perpendiculars to both. They meet at the ICR.', 'Drawing lines parallel to the velocities.'],
    ['Find ω of the rod = crank pin speed / its distance to the ICR.', 'Using the rod length as that distance.'],
  ],
};

export function initGuidedMode({ bar, host, onCheck }) {
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'gm-toggle';
  toggle.textContent = 'Guide';
  bar.appendChild(toggle);

  const panel = document.createElement('section');
  panel.className = 'gm-panel';
  panel.hidden = true;
  panel.setAttribute('aria-live', 'polite');
  host.parentElement.appendChild(panel);

  let steps = null;
  let title = '';
  let i = 0;

  const show = (open) => {
    panel.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
  };

  const render = () => {
    const [todo, watch] = steps[i];
    panel.innerHTML = `
      <p class="gm-step">Step ${i + 1} of ${steps.length}</p>
      <p class="gm-todo">${todo}</p>
      <p class="gm-watch">Watch out: ${watch}</p>
      <div class="gm-row">
        <button type="button" data-gm="back" ${i === 0 ? 'disabled' : ''}>Back</button>
        <button type="button" data-gm="check">Check my readings</button>
        <button type="button" data-gm="next">${i === steps.length - 1 ? 'Done' : 'Next'}</button>
      </div>`;
  };

  panel.addEventListener('click', (e) => {
    const act = e.target.closest('[data-gm]')?.dataset.gm;
    if (!act) return;
    if (act === 'check') {
      show(false);
      onCheck(`Check my readings for ${title}. I am on step ${i + 1}: ${steps[i][0]} Tell me any mistake and what to do next.`);
      return;
    }
    if (act === 'next' && i === steps.length - 1) {
      i = 0;
      show(false);
      return;
    }
    i += act === 'next' ? 1 : -1;
    render();
  });

  toggle.addEventListener('click', () => {
    if (panel.hidden && steps) render();
    show(panel.hidden && !!steps);
  });

  return {
    setSim(sim) {
      steps = GUIDES[sim?.id] || null;
      title = sim?.title || '';
      i = 0;
      toggle.hidden = !steps;
      show(false);
    },
  };
}
