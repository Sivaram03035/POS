import { Children, cloneElement, isValidElement } from 'react'
import { t } from './language.js'

export function localizedChildren(children, language) {
  return Children.map(children, (child) => {
    if (typeof child === 'string') return t(child, language)
    if (!isValidElement(child) || !child.props.children) return child
    return cloneElement(child, {}, localizedChildren(child.props.children, language))
  })
}
