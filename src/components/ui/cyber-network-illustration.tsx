/**
 * Decorative cyber-feather network for the JUSTCTIS sidebar.
 * True SVG geometry: contour nodes around the perimeter and PCB traces within.
 * Colors inherit the active light/dark theme and the user's selected accent.
 * No raster assets, real network identifiers, remote requests, or animation.
 */
const cyberFeatherContours = [
  "M525 46 C553 64 571 95 578 136 C590 180 577 216 560 242 L548 259 Q553 246 553 234 C543 255 519 279 505 284 L532 275 Q513 313 478 338 L462 348 L484 344 C457 382 433 393 404 402 L426 405 Q390 442 347 451 L365 457 Q324 479 291 481 L303 490 C265 509 225 510 207 523 C174 547 146 571 101 592 L121 533 C137 513 164 494 180 483 C188 449 193 411 210 384 Q227 353 255 338 Q249 356 255 371 C277 316 297 302 315 284 Q309 303 314 316 C341 270 365 249 382 231 Q376 253 382 263 C409 221 439 193 455 170 Q452 192 460 206 C485 160 505 95 525 46 Z",
  "M167 502 C145 476 110 445 99 417 C77 390 67 349 73 316 C77 287 73 263 89 226 C117 224 144 249 162 277 C158 263 149 252 140 249 C168 260 182 282 178 307 C200 322 205 348 193 368 C218 386 225 426 206 457 C200 474 185 491 167 502",
] as const;

/** Internal branches echo circuit boards rather than a filled-in feather. */
const cyberFeatherTraces = [
  "M157 513 L167 470 L140 442 L140 414",
  "M180 486 L176 449 L156 425 L156 386",
  "M202 463 L214 433 L241 414 L241 385",
  "M219 445 L251 446 L271 424 L293 424",
  "M252 423 L260 394 L282 375 L282 340",
  "M284 396 L306 369 L336 369 L349 352",
  "M311 374 L315 332 L340 309 L340 280",
  "M356 326 L366 302 L384 293 L383 268",
  "M391 288 L417 276 L431 246 L431 220",
  "M441 241 L462 221 L469 192 L470 172",
  "M485 156 L511 150 L531 122",
  "M206 485 L259 484 L277 471 L301 473",
  "M241 448 L282 444 L309 421 L345 421",
  "M279 413 L330 409 L355 388 L388 389",
  "M318 372 L363 371 L394 345 L431 345",
  "M354 332 L398 325 L430 297 L472 295",
  "M395 283 L428 278 L456 247 L493 244",
  "M447 227 L483 223 L506 203 L543 199",
  "M502 129 L516 109 L516 87",
  "M120 445 L106 413 L106 387",
  "M148 466 L146 425 L122 408 L122 370",
  "M167 481 L178 456 L178 418 L164 403",
  "M150 420 L121 390 L121 359 L107 345 L107 325",
  "M138 386 L139 356 L158 335 L158 311",
  "M162 406 L187 380 L185 361",
  "M117 316 L115 282 L132 262",
] as const;

/** Peripheral network follows the outline and links the larger nodes. */
const cyberFeatherMesh = [
  "M525 46 L481 101 L570 112 L525 46 M481 101 L460 163 L570 112 M570 112 L581 181 L543 199 M581 181 L550 243 L543 199 M460 163 L430 224 L543 199 M430 224 L369 271 L505 295 M369 271 L316 333 L472 295 M316 333 L255 395 L463 354 M255 395 L219 453 L399 417 M219 453 L191 500 L341 453 M191 500 L153 542 L291 492 M153 542 L105 592",
  "M89 226 L137 270 L75 280 L89 226 M137 270 L170 320 L79 349 M170 320 L196 392 L103 418 M196 392 L202 454 L128 454 L103 418 M128 454 L167 502",
] as const;

/** x, y, radius: nodes on the outer mesh and the interior traces. */
const cyberFeatherPads: ReadonlyArray<readonly [number, number, number]> = [
  [525, 46, 9], [481, 101, 5.5], [570, 112, 6],
  [460, 163, 5], [581, 181, 7], [430, 224, 5.5],
  [550, 243, 5.5], [369, 271, 5], [505, 295, 6],
  [316, 333, 5.5], [463, 354, 6], [255, 395, 5.5],
  [399, 417, 6], [219, 453, 6], [341, 453, 5],
  [191, 500, 5.5], [291, 492, 5], [153, 542, 6],
  [105, 592, 6.5], [89, 226, 8], [75, 280, 5.5],
  [137, 270, 5.5], [79, 349, 6.5], [170, 320, 5.5],
  [103, 418, 5.5], [196, 392, 5], [128, 454, 5],
  [202, 454, 4.5],
];

const cyberFeatherInnerPads: ReadonlyArray<readonly [number, number, number]> = [
  [157, 513, 7], [200, 481, 6.5], [241, 414, 5],
  [282, 340, 5.5], [314, 375, 8], [340, 280, 5],
  [383, 268, 5.5], [431, 220, 5.5], [486, 155, 8],
  [241, 385, 4], [293, 424, 4], [349, 352, 4.5],
  [388, 389, 4.5], [431, 345, 5], [472, 295, 4.5],
  [493, 244, 4.5], [543, 199, 4.5], [516, 87, 5],
  [106, 387, 4.5], [140, 414, 4.5], [156, 386, 5],
  [122, 370, 5], [107, 325, 5], [158, 311, 4.5],
  [185, 361, 5], [132, 262, 4.5], [164, 403, 4.5],
];

export function CyberNetworkIllustration() {
  return (
    <svg
      aria-hidden="true"
      className="cyber-network-svg"
      focusable="false"
      preserveAspectRatio="xMidYMax meet"
      viewBox="0 0 620 620"
      xmlns="http://www.w3.org/2000/svg"
    >
      <g fill="none" stroke="var(--circuit-blue)" strokeWidth="5.5"
        strokeLinecap="round" strokeLinejoin="round">
        {cyberFeatherContours.map((d) => <path d={d} key={d} />)}
      </g>
      <path
        d="M104 590 Q148 532 200 481 L314 375 Q412 267 486 155 Q508 115 525 46"
        fill="none"
        stroke="var(--circuit-blue)"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="7"
      />
      <g fill="none" stroke="var(--circuit-blue)" strokeWidth="3.7"
        strokeLinecap="round" strokeLinejoin="round">
        {cyberFeatherTraces.map((d) => <path d={d} key={d} />)}
      </g>
      <g fill="none" opacity=".7" stroke="var(--circuit-ink)" strokeWidth="2.7"
        strokeLinecap="round" strokeLinejoin="round">
        {cyberFeatherMesh.map((d) => <path d={d} key={d} />)}
      </g>
      <g fill="var(--circuit-surface)" stroke="var(--circuit-ink)" strokeWidth="3">
        {cyberFeatherPads.map(([cx, cy, r]) => (
          <circle key={cx + "-" + cy} cx={cx} cy={cy} r={r} />
        ))}
      </g>
      <g fill="var(--circuit-pad)" stroke="var(--circuit-blue)" strokeWidth="3">
        {cyberFeatherInnerPads.map(([cx, cy, r]) => (
          <circle key={cx + "-" + cy} cx={cx} cy={cy} r={r} />
        ))}
      </g>
    </svg>
  );
}
