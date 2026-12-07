import React from 'react';
import { useGate } from '../context/GateContext';
import { formatTime24 } from '../utils/qrGenerator';
import { Bell, MessageSquare, Mail, Trash2, X } from 'lucide-react';

interface NotificationDrawerProps {
  isOpen: boolean;
  onClose: () => void;
}

export const NotificationDrawer: React.FC<NotificationDrawerProps> = ({
  isOpen,
  onClose,
}) => {
  const { notifications, clearNotification } = useGate();

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 overflow-hidden bg-[#0A0C0F]/75 backdrop-blur-xs flex justify-end"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-[#171A20] h-full shadow-2xl border-l border-[#2B303C] flex flex-col"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-4 border-b border-[#2B303C] flex items-center justify-between bg-[#1F232B]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#4B7BE5]/20 border border-[#4B7BE5]/35 text-[#86A9FF] flex items-center justify-center">
              <Bell className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#F2F4F8]">
                Dispatched SMS &amp; Email Feeds
              </h2>
              <div className="text-[11px] text-[#A6B0C0]">
                Automated student, parent &amp; warden alerts
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-[#A6B0C0] hover:text-[#F2F4F8] p-1.5 rounded-lg bg-[#171A20] border border-[#2B303C] cursor-pointer"
            aria-label="Close notifications"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {notifications.length === 0 ? (
            <div className="py-16 text-center text-[#6F7889] text-xs">
              <Bell className="w-8 h-8 text-[#2B303C] mx-auto mb-2" />
              <div>No alerts dispatched yet</div>
            </div>
          ) : (
            notifications.map(notif => (
              <div
                key={notif.id}
                className="p-3.5 rounded-xl border border-[#2B303C] bg-[#1F232B] space-y-2 relative group"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    {notif.channel === 'SMS' ? (
                      <span className="flex items-center gap-1 text-[10px] font-bold text-[#66D8B4] bg-[#2FB68D]/15 px-2 py-0.5 rounded border border-[#2FB68D]/35">
                        <MessageSquare className="w-3 h-3" />
                        SMS Alert
                      </span>
                    ) : (
                      <span className="flex items-center gap-1 text-[10px] font-bold text-[#86A9FF] bg-[#4B7BE5]/15 px-2 py-0.5 rounded border border-[#4B7BE5]/35">
                        <Mail className="w-3 h-3" />
                        Official Email
                      </span>
                    )}
                    <span className="text-[11px] text-[#A6B0C0] font-medium">
                      To: {notif.recipientName}
                    </span>
                  </div>

                  <span className="font-mono text-[10px] text-[#6F7889]">
                    {formatTime24(notif.timestamp)}
                  </span>
                </div>

                <div className="text-xs font-bold text-[#F2F4F8]">{notif.title}</div>

                <p className="text-xs text-[#A6B0C0] leading-relaxed font-mono bg-[#101216] p-2.5 rounded border border-[#2B303C]">
                  {notif.message}
                </p>

                <div className="flex items-center justify-between pt-1">
                  <span className="text-[10px] text-[#6F7889] font-mono">
                    Recipient: {notif.recipientContact}
                  </span>
                  <button
                    type="button"
                    onClick={() => clearNotification(notif.id)}
                    className="opacity-70 hover:opacity-100 transition-opacity text-[#6F7889] hover:text-[#FF8A92] cursor-pointer"
                    title="Dismiss alert"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
