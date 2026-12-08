import { router } from 'expo-router';
import React from 'react';
import { CATS, fmtDS, LEAD_TONE, today } from '../lib/domain';
import { C, Pill, Row } from './kit';
export const isOpen = (l: any) => !['Converted', 'Lost'].includes(l.status);
export const LeadRow = ({ l, last }: any) => <Row title={l.name} sub={`${(CATS as any)[l.cat]?.short || 'Any'} · ${l.need || l.source || ''}`} sub2={l.followUp && isOpen(l) ? `Follow up ${l.followUp === today() ? 'today' : fmtDS(l.followUp)}` : ''} sub2Color={l.followUp < today() ? C.red : C.ambInk} right={<Pill text={l.status} tone={LEAD_TONE[l.status] || 'grey'} />} onPress={() => router.push(`/leads/${l.id}`)} last={last} />;
