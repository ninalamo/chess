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
    <div className="rounded-2xl border border-slate-700/70 bg-slate-900/75 p-5 shadow-xl shadow-black/30 backdrop-blur sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-bold text-white">{title}</h2>
        <span className="rounded-full border border-slate-700 bg-slate-800/80 px-2.5 py-0.5 text-[11px] font-medium text-slate-300">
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
              className={`relative flex flex-col items-center rounded-xl border p-2.5 transition duration-150 hover:-translate-y-0.5 ${
                selected
                  ? "border-amber-400 bg-amber-400/15 shadow-md shadow-amber-900/30 ring-2 ring-amber-400/40"
                  : "border-slate-700/80 bg-slate-800/60 hover:border-slate-500"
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
                className="h-12 w-12 object-contain drop-shadow-[0_2px_6px_rgba(0,0,0,0.45)]"
                loading="lazy"
              />
              <span className="mt-1 text-xs font-semibold text-white">
                {meta.name}
              </span>
              <span className="truncate text-[10px] text-amber-200/80">
                {getOptionName(pokemonId)}
              </span>
            </button>
          );
        })}
      </div>

      {/* Active piece helper */}
      <div className="mb-2.5 flex items-baseline justify-between text-xs text-slate-400">
        <span>
          Picking for{" "}
          <strong className="text-amber-300">
            {PIECE_META[activePiece].name}
          </strong>{" "}
          — {PIECE_META[activePiece].hint}
        </span>
      </div>

      {/* Pokemon sprite grid */}
      <div className="grid max-h-56 grid-cols-5 gap-1.5 overflow-y-auto rounded-xl border border-slate-800 bg-slate-950/80 p-2.5 sm:grid-cols-6">
        {options.map((pokemon) => {
          const isChosen = value[activePiece] === pokemon.id;
          return (
            <button
              key={pokemon.id}
              type="button"
              onClick={() => handleSelectPokemon(pokemon.id)}
              title={pokemon.name}
              className={`flex flex-col items-center rounded-lg border p-1.5 transition hover:scale-105 ${
                isChosen
                  ? "border-amber-400 bg-amber-400/20 ring-1 ring-amber-400/60"
                  : "border-transparent hover:border-slate-600 hover:bg-slate-800/80"
              }`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={pokemon.spriteUrl ?? getPokemonSpriteUrl(pokemon.id)}
                alt={pokemon.name}
                className="h-10 w-10 object-contain"
                loading="lazy"
              />
              <span className="w-full truncate text-center text-[10px] font-medium text-slate-300">
                {pokemon.name}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
