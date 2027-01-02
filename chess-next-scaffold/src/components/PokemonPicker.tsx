"use client";

import { useEffect, useState } from "react";
import {
  PIECE_META,
  PIECE_ORDER,
  POKEMON_OPTIONS,
  getPokemonName,
  getPokemonSpriteUrl,
  loadPokemonCatalog,
  type PokemonOption,
} from "@/lib/pokemon";
import type { PieceConfig, PieceKey } from "@/types/game";

interface PokemonPickerProps {
  value: PieceConfig;
  onChange: (next: PieceConfig) => void;
  title?: string;
  accentColor?: "white" | "black";
}

export function PokemonPicker({
  value,
  onChange,
  title = "Customize Your Pokémon Team",
  accentColor = "white",
}: PokemonPickerProps) {
  const [activePiece, setActivePiece] = useState<PieceKey>("p");
  const [options, setOptions] = useState<PokemonOption[]>(POKEMON_OPTIONS);

  useEffect(() => {
    let active = true;
    loadPokemonCatalog().then((list) => {
      if (active && list.length > 0) {
        setOptions(list);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const getOptionName = (id: number) =>
    options.find((p) => p.id === id)?.name ?? getPokemonName(id);

  const getOptionSprite = (id: number) =>
    options.find((p) => p.id === id)?.spriteUrl ?? getPokemonSpriteUrl(id);

  const handleSelectPokemon = (pokemonId: number) => {
    onChange({
      ...value,
      [activePiece]: pokemonId,
    });
  };

  const badgeClasses =
    accentColor === "white"
      ? "bg-white text-zinc-900 border border-zinc-400"
      : "bg-zinc-900 text-white border border-zinc-300";

  return (
    <div className="rounded-2xl border-t-4 border-[#4DAD5B] bg-white p-5 shadow-md sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-extrabold text-[#232323]">{title}</h2>
        <span className="rounded-full bg-[#30A7D7]/15 px-3 py-0.5 text-[11px] font-bold text-[#1B53BA]">
          Select a slot, then pick a Pokémon
        </span>
      </div>

      {/* Piece slots (Trainer Party Bar) */}
      <div className="mb-4 grid grid-cols-3 gap-2.5 sm:grid-cols-6">
        {PIECE_ORDER.map((piece) => {
          const meta = PIECE_META[piece];
          const selected = activePiece === piece;
          const pokemonId = value[piece];

          return (
            <button
              key={piece}
              type="button"
              onClick={() => setActivePiece(piece)}
              className={`relative flex flex-col items-center rounded-xl border-2 p-2.5 transition duration-150 hover:-translate-y-0.5 ${
                selected
                  ? "border-[#E3350D] bg-[#FFCB05]/20 shadow-sm ring-2 ring-[#FFCB05]/60"
                  : "border-slate-200 bg-[#f7f7f7] hover:border-[#30A7D7]"
              }`}
            >
              <span
                className={`absolute left-1.5 top-1.5 rounded px-1.5 py-0.5 text-[10px] font-extrabold leading-none shadow-sm ${badgeClasses}`}
              >
                {meta.shortLabel}
              </span>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={getOptionSprite(pokemonId)}
                alt={getOptionName(pokemonId)}
                className="h-12 w-12 object-contain"
                loading="lazy"
              />
              <span className="mt-1 text-xs font-bold text-[#232323]">
                {meta.name}
              </span>
              <span className="truncate text-[10px] font-semibold text-[#1B53BA]">
                {getOptionName(pokemonId)}
              </span>
            </button>
          );
        })}
      </div>

      {/* Active piece helper */}
      <div className="mb-2.5 flex items-baseline justify-between text-xs text-slate-600">
        <span>
          Picking for{" "}
          <strong className="text-[#E3350D]">
            {PIECE_META[activePiece].name}
          </strong>{" "}
          — {PIECE_META[activePiece].hint}
        </span>
      </div>

      {/* Pokemon sprite grid */}
      <div className="grid max-h-56 grid-cols-5 gap-1.5 overflow-y-auto rounded-xl border-2 border-slate-200 bg-[#f2f2f2] p-2.5 sm:grid-cols-6">
        {options.map((pokemon) => {
          const isChosen = value[activePiece] === pokemon.id;
          return (
            <button
              key={pokemon.id}
              type="button"
              onClick={() => handleSelectPokemon(pokemon.id)}
              title={pokemon.name}
              className={`flex flex-col items-center rounded-lg border-2 p-1.5 transition hover:scale-105 ${
                isChosen
                  ? "border-[#E3350D] bg-white shadow-sm ring-1 ring-[#FFCB05]"
                  : "border-transparent bg-white/70 hover:border-[#30A7D7] hover:bg-white"
              }`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={pokemon.spriteUrl ?? getPokemonSpriteUrl(pokemon.id)}
                alt={pokemon.name}
                className="h-10 w-10 object-contain"
                loading="lazy"
              />
              <span className="w-full truncate text-center text-[10px] font-semibold text-[#313131]">
                {pokemon.name}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
