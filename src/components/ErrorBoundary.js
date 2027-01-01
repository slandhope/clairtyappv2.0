import { Component } from 'react'
import { ScrollView, Text, View } from 'react-native'

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { error: null }
  }

  static getDerivedStateFromError(error) {
    return { error }
  }

  render() {
    if (this.state.error) {
      return (
        <View style={{ flex: 1, backgroundColor: '#12121a', padding: 24, paddingTop: 72 }}>
          <Text style={{ color: '#fff', fontSize: 20, fontWeight: '800', marginBottom: 12 }}>
            Something went wrong
          </Text>
          <ScrollView>
            <Text style={{ color: 'rgba(255,255,255,0.75)', fontSize: 13 }}>
              {String(this.state.error?.message || this.state.error)}
            </Text>
          </ScrollView>
        </View>
      )
    }
    return this.props.children
  }
}
