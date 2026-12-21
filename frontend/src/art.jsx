import { Soup, Sparkle } from "lucide-react";

export function Brand() {
  return (
    <div className="brand">
      <span>
        <Soup size={27} strokeWidth={1.8} />
        <Sparkle size={13} />
      </span>
      Twiggy <i>Genie</i>
    </div>
  );
}

// Hand-drawn menu motifs. They illustrate categories, not serving sizes or ingredients.
function Leaves({ x, y, rot = 0 }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${rot})`}>
      <path
        d="M0 0Q-15 -3 -13 -18Q2 -16 0 0M0 0Q-1 -16 13 -14Q15 -2 0 0"
        fill="#437349"
      />
      <path
        d="M-8 -12L1 2M0 1L8 -9"
        fill="none"
        stroke="#a7b36f"
        strokeWidth="1.4"
      />
    </g>
  );
}
function Katori({ x, y, r, fill = "#cb5428", side = false }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${r / 50})`}>
      <circle r="52" cy="4" fill="#824723" opacity=".33" />
      <circle r="50" fill="#fffae3" stroke="#c99966" strokeWidth="2" />
      <circle r="43" fill={fill} />
      {Array.from({ length: 17 }, (_, i) => {
        const a = i * 2.4;
        const d = 8 + Math.sqrt(i) * 6.5;
        return (
          <g
            key={i}
            transform={`translate(${d * Math.cos(a)} ${d * Math.sin(a)}) rotate(${i * 41})`}
          >
            {side ? (
              <circle r={i % 2 ? 5 : 3} fill={i % 2 ? "#92ab55" : "#40774a"} />
            ) : (
              <rect
                x="-6"
                y="-6"
                width={i % 2 ? 11 : 15}
                height={i % 2 ? 14 : 10}
                fill={["#ffcb74", "#ea8839", "#ffb351"][i % 3]}
                stroke="#a84926"
                strokeWidth="1"
                rx="3"
              />
            )}
          </g>
        );
      })}
      <path
        d="M-25 -20Q-38 22 -2 29T27 -10Q21 -31 -3 -21T-8 10"
        fill="none"
        stroke="#ffefbe"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <Leaves x={3} y={8} rot={-12} />
    </g>
  );
}
function Bread({ x, y, angle }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${angle})`}>
      <path
        d="M-61 20Q-58 -40 -7 -45T62 20Q18 24 -61 20"
        stroke="#bc6a33"
        strokeWidth="3"
        fill="#f5b353"
      />
      <path d="M-54 14Q-40 -40 -6 -38T54 12Z" fill="#ffcf7f" />
      {Array.from({ length: 16 }, (_, i) => (
        <ellipse
          key={i}
          cx={Math.sin(i * 4) * 33}
          cy={Math.cos(i * 2.3) * 16 - 6}
          rx={(i % 3) + 2}
          ry="2"
          fill="#bf642e"
          opacity=".75"
        />
      ))}
    </g>
  );
}
export function Feast() {
  return (
    <svg className="feast" viewBox="0 0 360 350" aria-hidden="true">
      <circle cx="182" cy="185" r="148" fill="#121c19" opacity=".18" />
      <circle
        cx="178"
        cy="173"
        r="146"
        fill="#e6aa63"
        stroke="#fff4c9"
        strokeWidth="5"
      />
      <circle
        cx="178"
        cy="173"
        r="136"
        fill="#ffdda1"
        stroke="#ae632d"
        strokeWidth="2"
      />
      <circle
        cx="178"
        cy="173"
        r="132"
        fill="#edbc71"
        stroke="#ffeaba"
        strokeWidth="2"
      />
      <path
        d="M65 160Q67 64 191 56Q322 118 280 238Q182 338 82 250Z"
        fill="#63864b"
      />
      <path
        d="M52 118L275 267M109 119L173 139M126 169L146 228"
        fill="none"
        stroke="#92a65b"
        strokeWidth="4"
      />
      <circle cx="142" cy="149" r="70" fill="#fff1d3" />
      {Array.from({ length: 144 }, (_, i) => (
        <g
          key={i}
          transform={`translate(${141 + 5.65 * Math.sqrt(i) * Math.cos(i * 2.4)} ${148 + 5.65 * Math.sqrt(i) * Math.sin(i * 2.4)}) rotate(${i * 58})`}
        >
          <ellipse
            rx="5"
            ry="1.8"
            fill={
              [
                "#fffdf4",
                "#f8d28c",
                "#fffdf4",
                "#fffcde",
                "#f69936",
                "#ebce92",
              ][i % 6]
            }
          />
        </g>
      ))}
      <Katori x={243} y={147} r={60} />
      <Katori x={209} y={80} r={36} fill="#ed8b26" />
      <Katori x={99} y={224} r={42} fill="#fff4ce" side />
      <Bread x={200} y={258} angle={-26} />
      <Bread x={185} y={239} angle={-12} />
      <g transform="translate(270 220) rotate(36)">
        <path
          d="M-24 0A24 24 0 0 0 24 0Z"
          fill="#fae559"
          stroke="#fffcc0"
          strokeWidth="4"
        />
        <path
          d="M-15 14L0 0V21M0 0L14 14"
          stroke="#fffbc3"
          strokeWidth="2"
          fill="none"
        />
      </g>
      <Leaves x={134} y={147} rot={35} />
      <Leaves x={56} y={74} rot={-15} />
      <Leaves x={303} y={286} rot={39} />
      <path d="M43 245Q4 254 17 305Q18 267 46 258Z" fill="#db4121" />
      <path
        d="M40 257Q48 253 46 236"
        fill="none"
        stroke="#466842"
        strokeWidth="4"
      />
      <path
        d="M299 45Q301 63 317 65Q301 67 299 84Q295 67 280 65Q295 62 299 45"
        fill="#f69354"
      />
    </svg>
  );
}
export function Plate({ name }) {
  const dessert = /dessert|sweet|cake|custard|jamun|rasmalai/i.test(name);
  const dosa = /dosa|roti|south indian|paratha|naan/i.test(name);
  return (
    <svg className="plate" viewBox="0 0 120 120" aria-hidden="true">
      <circle cx="60" cy="64" r="54" fill="#af6f36" opacity=".19" />
      <circle
        cx="60"
        cy="60"
        r="54"
        fill="#fffaf0"
        stroke="#ebdbbd"
        strokeWidth="2"
      />
      {dosa ? (
        <>
          <Katori x={85} y={48} r={22} />
          <Katori x={69} y={82} r={17} fill="#f3edc9" side />
          <Bread x={44} y={55} angle={-64} />
        </>
      ) : dessert ? (
        <>
          <circle cx="60" cy="60" r="43" fill="#fcd99d" />
          {[
            [46, 46],
            [79, 54],
            [55, 79],
          ].map(([x, y]) => (
            <g key={x}>
              <circle cx={x} cy={y} r="16" fill="#a54c23" />
              <circle cx={x - 4} cy={y - 5} r="9" fill="#cd7336" />
              <Leaves x={x} y={y} rot={x} />
            </g>
          ))}
        </>
      ) : (
        <Katori
          x={60}
          y={60}
          r={50}
          side={/healthy|salad|sambar/i.test(name)}
          fill={/healthy|salad/i.test(name) ? "#d9dc80" : "#ba4521"}
        />
      )}
    </svg>
  );
}
