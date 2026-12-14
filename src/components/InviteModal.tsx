import { useEffect, useMemo, useState } from 'react';
import { X, Link as LinkIcon, Copy, Check, Share2, UserPlus, Users, Loader2 } from 'lucide-react';
import { useApp } from '../store';
import { useI18n } from '../i18n';
import { useToast } from '../context/ToastContext';
import type { Profile } from '../types';

interface Props {
  onClose: () => void;
}

export default function InviteModal({ onClose }: Props) {
  const {
    currentUser, activeFamilyId, familyMemberships,
    getFriends, getFamilyMembers, addFriendToFamily,
  } = useApp();
  const { t } = useI18n();
  const { toast } = useToast();
  const [copied, setCopied] = useState(false);
  const [friends, setFriends] = useState<Profile[]>([]);
  const [members, setMembers] = useState<Profile[]>([]);
  const [loadingPeople, setLoadingPeople] = useState(true);
  const [addingFriendId, setAddingFriendId] = useState<string | null>(null);

  const family = familyMemberships.find((item) => item.family_id === activeFamilyId);
  const isOwner = family?.role === 'owner';
  const inviteLink = `${window.location.origin}?invite=${activeFamilyId || currentUser?.id || ''}`;
  const memberIds = useMemo(() => new Set(members.map((member) => member.id)), [members]);
  const availableFriends = friends.filter((friend) => !memberIds.has(friend.id));

  useEffect(() => {
    if (!currentUser || !activeFamilyId) {
      setLoadingPeople(false);
      return;
    }
    let active = true;
    setLoadingPeople(true);
    Promise.all([getFriends(currentUser.id), getFamilyMembers(activeFamilyId)])
      .then(([friendProfiles, familyMembers]) => {
        if (!active) return;
        setFriends(friendProfiles);
        setMembers(familyMembers);
      })
      .catch((error: unknown) => {
        if (active) toast(`${t('common.error')}: ${error instanceof Error ? error.message : String(error)}`, 'error');
      })
      .finally(() => {
        if (active) setLoadingPeople(false);
      });
    return () => { active = false; };
  }, [activeFamilyId, currentUser?.id, getFamilyMembers, getFriends, t, toast]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(inviteLink);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast(t('invite.copyFail') + ' ' + inviteLink, 'warning');
    }
  };

  const handleShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: t('invite.shareTitle'),
          text: t('invite.shareText'),
          url: inviteLink,
        });
      } catch {
        // The share sheet can be dismissed by the user.
      }
    } else {
      await handleCopy();
    }
  };

  const handleAddFriend = async (friend: Profile) => {
    if (!activeFamilyId) return;
    setAddingFriendId(friend.id);
    try {
      await addFriendToFamily(friend.id, activeFamilyId);
      setMembers((previous) => [...previous, friend]);
      toast(t('invite.memberAdded'), 'success');
    } catch (error) {
      toast(`${t('common.error')}: ${error instanceof Error ? error.message : String(error)}`, 'error');
    } finally {
      setAddingFriendId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] bg-bark/60 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in" onClick={onClose}>
      <div className="bg-white dark:bg-[#232020] rounded-3xl w-full max-w-lg max-h-[90vh] overflow-hidden shadow-2xl animate-slide-up flex flex-col" onClick={(e) => e.stopPropagation()}>
        <div className="p-4 border-b border-bark/10 dark:border-white/10 flex justify-between items-center">
          <div>
            <h3 className="font-serif text-xl font-bold text-bark dark:text-white">{t('invite.title')}</h3>
            {family && <p className="text-xs text-bark/50 dark:text-white/50 mt-1">{family.name}</p>}
          </div>
          <button onClick={onClose} aria-label={t('common.close')} className="text-bark/50 hover:text-bark dark:text-white/50"><X size={24} /></button>
        </div>

        <div className="p-5 space-y-5 overflow-y-auto">
          <div className="rounded-2xl bg-gradient-to-br from-sage/10 via-cream to-terra/10 p-4 text-center">
            <div className="text-4xl mb-2">🕊️</div>
            <p className="text-sm text-bark/70 dark:text-white/70">{t('invite.accessNote')}</p>
          </div>

          {isOwner && (
            <section className="space-y-3">
              <p className="text-sm font-semibold text-bark dark:text-white">{t('invite.linkHeading')}</p>
              <div className="bg-sage/5 dark:bg-white/5 border border-sage/20 dark:border-white/10 rounded-xl p-3 flex items-center gap-2">
                <LinkIcon size={16} className="text-sage shrink-0" />
                <p className="text-xs text-bark/80 dark:text-white/80 truncate flex-1">{inviteLink}</p>
              </div>
              <div className="flex gap-2">
                <button onClick={handleCopy} className="btn-primary flex-1 py-2.5 flex items-center justify-center gap-2">
                  {copied ? <><Check size={18} /> {t('common.copied')}</> : <><Copy size={18} /> {t('common.copy')}</>}
                </button>
                <button onClick={handleShare} aria-label={t('feed.share')} className="px-4 py-2.5 rounded-2xl bg-sage/10 hover:bg-sage/20 text-sageDark dark:text-sage transition flex items-center gap-2 font-medium">
                  <Share2 size={18} />
                </button>
              </div>
              <p className="text-xs text-bark/40 dark:text-white/40 text-center">{t('invite.alwaysValid')}</p>
            </section>
          )}

          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="font-semibold text-bark dark:text-white flex items-center gap-2">
                <Users size={17} className="text-sage" /> {t('invite.membersHeading')}
              </h4>
              <span className="text-xs text-bark/50 dark:text-white/50">{members.length}</span>
            </div>
            {loadingPeople ? (
              <div className="py-5 flex justify-center text-sage"><Loader2 size={22} className="animate-spin" /></div>
            ) : members.length === 0 ? (
              <p className="text-sm text-bark/50 dark:text-white/50">{t('invite.noMembers')}</p>
            ) : (
              <div className="space-y-2 max-h-36 overflow-y-auto">
                {members.map((member) => (
                  <div key={member.id} className="flex items-center gap-3 p-2 rounded-xl bg-cream/60 dark:bg-white/5">
                    <img src={member.avatar_url} alt="" className="w-9 h-9 rounded-full object-cover bg-sage/10" />
                    <span className="text-sm text-bark dark:text-white truncate">{member.full_name}</span>
                    {member.id === currentUser?.id && <span className="ml-auto text-[11px] text-sage">{t('invite.you')}</span>}
                  </div>
                ))}
              </div>
            )}
          </section>

          {isOwner && (
            <section className="space-y-3 border-t border-bark/10 dark:border-white/10 pt-4">
              <h4 className="font-semibold text-bark dark:text-white flex items-center gap-2">
                <UserPlus size={17} className="text-terra" /> {t('invite.addFriendHeading')}
              </h4>
              {loadingPeople ? (
                <p className="text-sm text-bark/50 dark:text-white/50">{t('common.loading')}</p>
              ) : availableFriends.length === 0 ? (
                <p className="text-sm text-bark/50 dark:text-white/50">{t('invite.noFriends')}</p>
              ) : (
                <div className="space-y-2 max-h-48 overflow-y-auto">
                  {availableFriends.map((friend) => (
                    <div key={friend.id} className="flex items-center gap-3 p-2 rounded-xl border border-bark/5 dark:border-white/10">
                      <img src={friend.avatar_url} alt="" className="w-9 h-9 rounded-full object-cover bg-sage/10" />
                      <span className="text-sm text-bark dark:text-white truncate flex-1">{friend.full_name}</span>
                      <button
                        type="button"
                        disabled={addingFriendId !== null}
                        onClick={() => handleAddFriend(friend)}
                        className="px-3 py-2 rounded-xl bg-sage/10 text-sageDark dark:text-sage text-xs font-semibold hover:bg-sage/20 disabled:opacity-50 transition"
                      >
                        {addingFriendId === friend.id ? <Loader2 size={16} className="animate-spin" /> : t('invite.addFriend')}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
