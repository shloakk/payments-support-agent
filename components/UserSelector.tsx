'use client';

import { DEMO_USERS, type DemoUser } from '@/lib/types';

export default function UserSelector({
  selectedId,
  onSelect,
}: {
  selectedId: string;
  onSelect: (user: DemoUser) => void;
}) {
  return (
    <div className="flex gap-3 flex-wrap">
      {DEMO_USERS.map((user) => {
        const isSelected = user.id === selectedId;
        return (
          <button
            key={user.id}
            onClick={() => onSelect(user)}
            className={`flex items-center gap-2.5 rounded-xl border px-4 py-2.5 text-left transition-all ${
              isSelected
                ? 'border-indigo-500 bg-indigo-50 shadow-sm'
                : 'border-gray-200 bg-white hover:border-gray-300 hover:shadow-sm'
            }`}
          >
            <div
              className={`flex h-9 w-9 items-center justify-center rounded-full text-sm font-semibold ${
                isSelected ? 'bg-indigo-600 text-white' : 'bg-gray-100 text-gray-600'
              }`}
            >
              {user.avatarInitials}
            </div>
            <div>
              <p className={`text-sm font-medium ${isSelected ? 'text-indigo-900' : 'text-gray-900'}`}>
                {user.name}
              </p>
              <p className="text-xs text-gray-500 mt-0.5 max-w-[160px] leading-tight">
                {user.scenario}
              </p>
            </div>
          </button>
        );
      })}
    </div>
  );
}
