/** MKT-108 M5 — How to read a board (the member Learn page). Fixed text only; it reads nothing from the server. */
import React from 'react';
import { Text, View } from 'react-native';
import { HOME_COPY as C } from '@/constants/memberHomeCopy';
import { MemberPage, m } from '@/components/member/MemberPage';
import { MemberNav } from '@/components/member/parts';

export default function MemberLearn() {
  return (
    <MemberPage title={C.learnTitle}>
      <MemberNav />
      <Text accessibilityRole="header" style={m.h1}>{C.learnTitle}</Text>
      {C.learn.map(sec => (
        <View key={sec.h}>
          <Text accessibilityRole="header" style={m.h2}>{sec.h}</Text>
          {sec.p.map(line => <Text key={line} style={m.p}>{line}</Text>)}
        </View>
      ))}
      <Text style={m.small}>{C.foot}</Text>
    </MemberPage>
  );
}
