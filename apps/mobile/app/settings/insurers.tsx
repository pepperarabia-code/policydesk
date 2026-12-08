import React, { useState } from 'react';
import { useStore } from '../../src/lib/store';
import { Btn, Card, Empty, Field, Note, Row, Screen } from '../../src/ui/kit';

export default function Insurers() {
  const st = useStore(); const [n, setN] = useState(''); const list: string[] = st.profile?.insurers || [];
  return (
    <Screen title="Insurance companies" sub="Your extra companies">
      <Card style={{ gap: 10 }}><Field label="Add a company" value={n} onChangeText={setN} placeholder="Company name" /><Btn v="pri" title="Add" onPress={async () => { if (!n.trim()) return; await st.saveProfile({ insurers: [...new Set([...list, n.trim()])] }); setN(''); }} /></Card>
      {list.length ? <Card flush>{list.map((x, i) => <Row key={x} title={x} right={<Btn small v="dang" title="Remove" onPress={() => st.saveProfile({ insurers: list.filter((y) => y !== x) })} />} last={i === list.length - 1} />)}</Card> : <Empty title="No extra companies" msg="The common insurers are already in every list." />}
      <Note>Companies you type in a policy form are added here automatically.</Note>
    </Screen>
  );
}
