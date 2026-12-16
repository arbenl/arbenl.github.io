export function RideScene() {
  return (
    <svg className="scene" viewBox="0 0 580 286" aria-hidden="true">
      <defs>
        <g id="pine">
          <path fill="var(--tree)" d="M0 0l-14 47h7l-14 40h42L8 47h6Z" />
          <path
            stroke="#153949"
            strokeWidth="3"
            d="M0 33v68m0-34 9-12M0 78l-9-9"
          />
        </g>
        <g id="wheel">
          <circle r="21" fill="#10283b" />
          <circle r="12" fill="#fff7d9" />
          <circle r="7" fill="#526574" />
        </g>
        <pattern id="win" width="13" height="12" patternUnits="userSpaceOnUse">
          <path stroke="var(--tree)" opacity=".45" strokeWidth="5" d="M6 1v7" />
        </pattern>
      </defs>
      <circle cx="382" cy="108" r="76" fill="#ffcd71" />
      <path
        fill="white"
        opacity=".85"
        d="M56 101h150q-5-13-35-11c-9-28-55-24-58 0q-34-4-57 11M371 75h161q-12-14-54-11c-10-32-51-16-54 0-25-3-36 3-53 11"
      />
      <path
        fill="var(--far)"
        d="M0 286 94 163l61 7 103-81 70 58 35-27 30 13 103-52 84 39v166H0"
      />
      <path fill="var(--mid)" d="M27 286 235 141l95 40L500 99l80 65v122H46" />
      <g fill="var(--block)">
        <path d="M258 201v-53h32v-27h36v35h28v-47h16v-9h13v9h7v39h16v-14h31v72Z" />
        <path
          d="M280 201v-53h10v-27h36v35h28v-47h36v39h16v-14h31v72Z"
          fill="url(#win)"
        />
        <path stroke="var(--block)" strokeWidth="3" d="M375 104V83" />
        <path
          fill="#fff8e5"
          d="M395 191v-29h12a15 15 0 0 1 30 0h6v-18a21 21 0 0 1 42 0v18h5a15 15 0 0 1 30 0h10v38Z"
        />
        <path d="M395 165h135v26H395Z" fill="url(#win)" />
      </g>
      <path
        fill="var(--low)"
        d="M0 286Q90 176 165 195T370 187Q505 165 580 142V286"
      />
      <use href="#pine" transform="translate(154 134) scale(.85)" />
      <use href="#pine" transform="translate(125 162) scale(.64)" />
      <use href="#pine" transform="translate(550 74) scale(1.32)" />
      <use href="#pine" transform="translate(516 116) scale(.97)" />
      <path fill="var(--tree)" d="M0 286Q82 216 158 226Q482 230 580 173V286" />
      <path fill="#26435a" d="M20 286Q151 219 413 221L580 199V286" />
      <path
        fill="none"
        stroke="#fff7df"
        strokeWidth="4"
        d="M44 276Q162 223 413 221L580 199"
      />
      <path
        stroke="#fff7df"
        strokeWidth="4"
        stroke-dasharray="39 23"
        fill="none"
        d="M96 290Q235 247 580 239"
      />
      <g transform="translate(239 155) rotate(-4 110 54)">
        <ellipse cx="113" cy="93" rx="124" ry="9" fill="#12293c" />
        <path
          fill="#ef8327"
          stroke="#132f40"
          strokeWidth="3"
          d="M0 68q0-18 14-23L38 8Q44 0 62 0h58q15 0 30 14l30 28 40 11q13 4 14 20l-1 11-234-1Z"
        />
        <path
          fill="#ffbf37"
          d="M2 68q0-18 14-22l27-36q4-6 18-6h59q14 0 28 13l30 27 42 11q7 2 9 10Z"
        />
        <path fill="#18394a" d="M26 42 47 13q4-4 13-4h58q13 0 24 12l22 21Z" />
        <path
          fill="#82bfc6"
          d="m32 39 19-24h30v24Zm58 0V15h29q9 0 18 9l16 15Z"
        />
        <path fill="#dff6ed" d="M52 15h17L50 39H33Zm51 0h11L96 39h-6v-6Z" />
        <path
          fill="none"
          stroke="#975720"
          strokeWidth="2"
          d="M85 5v69h74V45M55 52h12m32 0h12"
        />
        <path fill="#feefbc" d="M209 55q19 0 20 12h-19Z" />
        <path stroke="#a63530" strokeWidth="8" d="M6 57h14" />
        <path
          stroke="#10283b"
          strokeWidth="7"
          strokeLinecap="round"
          d="M-1 81h234"
        />
        <use href="#wheel" x="43" y="79" />
        <use href="#wheel" x="187" y="79" />
      </g>
      <g stroke="#183f52" fill="none" strokeWidth="2.4" strokeLinecap="round">
        <path d="M220 52q8-1 13 6 2-8 13-10M272 65q6-1 9 5 3-7 10-7M292 31q7 0 11 6 3-8 13-9" />
      </g>
    </svg>
  );
}
