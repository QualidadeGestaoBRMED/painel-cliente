// O "?" dos dashboards da BR MED: um círculo pequeno que explica como o número (ou a seção) é lido.
// O texto aparece abaixo, no hover e no foco do teclado.
export function Ajuda({ rotulo, texto }: { rotulo: string; texto: string }) {
  return (
    <span className="group relative inline-flex">
      <button
        type="button"
        aria-label={rotulo}
        className="size-[17px] flex-none rounded-full border border-[#7EBFCC] bg-[#E8F2F4] text-[11px] font-semibold leading-[15px] text-[#007891] transition-colors hover:bg-[#D3E9EE] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        ?
      </button>
      <span
        role="tooltip"
        className="pointer-events-none absolute left-1/2 top-full z-20 mt-2 w-64 -translate-x-1/2 rounded-lg bg-[#193B4F] px-3 py-2 text-xs font-normal leading-snug tracking-normal text-white opacity-0 shadow-lg transition-opacity group-focus-within:opacity-100 group-hover:opacity-100"
      >
        {texto}
      </span>
    </span>
  );
}
